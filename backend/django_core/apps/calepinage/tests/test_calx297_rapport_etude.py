"""CALX297 — le rapport d'étude PDF et son endpoint.

Ce qui est prouvé ici :

* le rapport assemble les sections DÉCLARÉES par ``rapport_etude.json``
  (CALX292), dans leur ordre, titrées dans la langue servie ;
* une section dont une ``entrees_exigees`` manque est imprimée AVEC sa phrase
  de motif et le nom des données manquantes — jamais vide, jamais masquée ;
* un résultat porteur d'une clé de coût est REFUSÉ à l'entrée, clé nommée
  (pare-feu repris de la note de calcul) ; un calepinage sans résultat est
  refusé en nommant ``resultat`` ;
* le HTML ne contient aucun mot de montant, aucun accès réseau, et porte
  l'empreinte (``hash_entree`` court + ``version_moteur``) dans son pied
  courant ; ``?langue=ar`` rend le français EN LE DISANT ;
* le PDF et l'aperçu partagent UNE fonction de mise en page, et le PDF passe
  par ``core.pdf.render_pdf`` ;
* en base (CI) : ``GET …/rapport-etude.pdf/`` rend le PDF borné société et
  permission, 400 + champ nommé sans résultat ou sur une clé de coût ;
* ``@tag('pdf')`` : un calepinage simulé rend un PDF NON VIDE dont le texte
  extrait ne contient aucun mot de montant.

Run :
    python manage.py test apps.calepinage.tests.test_calx297_rapport_etude -v2
"""
import importlib
import copy
import json
import pathlib
import re
import unittest
from types import SimpleNamespace
from unittest import mock

from django.test import tag

from apps.calepinage.models import Calepinage
from apps.calepinage.services.documents import mise_en_page
from apps.calepinage.services.rapport import (
    RapportRefuse, construire_rapport, html_de_rapport, html_du_rapport,
    rendre_rapport, sections_declarees,
)

from .acal_livrables_helpers import get_apres_preparation
from .test_api_liste import BaseApiCalepinage, url_detail
from .test_cal171_planche import LAYOUT

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]
ECHANTILLON = json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_resultat.json')
    .read_text(encoding='utf-8'))
CONTRAT = json.loads(
    (RACINE_APP / 'contract_samples' / 'rapport_etude.json')
    .read_text(encoding='utf-8'))['exemple']['sections']
SOURCE = (RACINE_APP / 'services' / 'rapport' / '__init__.py').read_text(
    encoding='utf-8')

#: Un calepinage NON ENREGISTRÉ, sans société ni client : aucune lecture en
#: base (ni verrou, ni corbeille, ni CRM).
NU = SimpleNamespace(company=None, client_id=None, lead_id=None,
                     titre='Villa Anfa', resultat=None, pk=None)
SITE = {'ville': 'Bouskoura', 'adresse': 'Zone industrielle',
        'source': 'roof_point', 'pin': None, 'outline': None}
IDENTITE = {'titre_document': "Rapport d'étude", 'projet': 'Villa Anfa',
            'client': 'Mme Bennani', 'produit_le': '23/09/2026'}
STYLES = {'nom_affiche': 'Soleil Atlas', 'logo_url': '',
          'couleur_primaire': '', 'couleur_secondaire': ''}

#: Mots de montant, en JETONS ENTIERS (CALX327 élargira la garde à tout
#: document) — « marge » n'y est pas : c'est un mot GÉOMÉTRIQUE du moteur.
MOTS_DE_MONTANT = re.compile(
    r'(?<![\w-])(MAD|DH|prix|coût|cout|montant|remise|TTC|HT)(?![\w-])|€',
    re.IGNORECASE)


#: ACAL834 — un dimensionnement de pompage enregistré (clé ``exemple_enregistre``
#: de ``calepinage_pompage.json``, posée par ACAL831).
POMPAGE_STOCKE = {'pompage_dernier': json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_pompage.json')
    .read_text(encoding='utf-8'))['exemple_enregistre']}


def resultat(cle='exemple'):
    return copy.deepcopy(ECHANTILLON[cle])


def rapport(**options):
    options.setdefault('resultat', resultat())
    options.setdefault('resultat_stocke', POMPAGE_STOCKE)  # ACAL834
    options.setdefault('site', SITE)
    options.setdefault('identite', IDENTITE)
    options.setdefault('styles', STYLES)
    return construire_rapport(NU, **options)


class AssemblageTest(unittest.TestCase):
    def test_les_sections_sont_celles_du_contrat_dans_son_ordre(self):
        codes = [s['code'] for s in rapport()['sections']]
        attendus = [s['code'] for s in sorted(CONTRAT,
                                              key=lambda s: s['ordre'])]
        self.assertEqual(codes, attendus)
        self.assertEqual([s['code'] for s in sections_declarees()], attendus)

    def test_un_resultat_simule_rend_toutes_les_sections_disponibles(self):
        for section in rapport()['sections']:
            with self.subTest(section=section['code']):
                self.assertTrue(section['disponible'], section['manque'])
                self.assertIsNone(section['motif'])

    def test_une_entree_manquante_rend_la_section_avec_son_motif(self):
        sections = {s['code']: s for s in
                    rapport(resultat=resultat('exemple_vide'))['sections']}
        production = sections['production']
        self.assertFalse(production['disponible'])
        self.assertEqual(production['manque'],
                         ['production.total.p50_kwh', 'production.mensuel[]'])
        self.assertTrue(production['motif'])
        # La pose est connue d'un calepinage non simulé : le système reste.
        self.assertTrue(sections['systeme']['disponible'])

    def test_sans_resultat_le_rapport_refuse_en_nommant_resultat(self):
        for vide in (None, {}):
            with self.subTest(resultat=vide):
                with self.assertRaises(RapportRefuse) as capture:
                    construire_rapport(NU, resultat=vide, site=SITE,
                                       identite=IDENTITE, styles=STYLES)
                self.assertEqual(capture.exception.champ, 'resultat')

    def test_une_cle_de_cout_est_refusee_a_l_entree(self):
        donnees = resultat()
        donnees['pose']['prix_achat_total'] = 12345
        with self.assertRaises(RapportRefuse) as capture:
            rapport(resultat=donnees)
        self.assertIn('prix_achat', capture.exception.champ)
        self.assertIn('prix_achat', str(capture.exception))

    def test_une_cle_de_cout_du_resultat_stocke_est_refusee_aussi(self):
        with self.assertRaises(RapportRefuse) as capture:
            rapport(resultat_stocke={'cout_revient': 1})
        self.assertIn('cout_revient', capture.exception.champ)

    def test_les_marges_geometriques_ne_sont_pas_des_couts(self):
        donnees = resultat()
        donnees['marges'] = {'troncon_min_cm': 12}
        donnees['marge_troncon_min'] = 12
        rapport(resultat=donnees)  # ne lève pas

    def test_une_section_inconnue_est_refusee_en_la_nommant(self):
        with self.assertRaises(RapportRefuse) as capture:
            rapport(sections=['garde', 'section_fantome'])
        self.assertEqual(capture.exception.champ, 'sections')
        self.assertIn('section_fantome', str(capture.exception))

    def test_une_selection_garde_l_ordre_du_contrat(self):
        codes = [s['code'] for s in
                 rapport(sections=['pertes', 'garde'])['sections']]
        self.assertEqual(codes, ['garde', 'pertes'])


class NoteDeValidationTest(unittest.TestCase):
    """ACAL475 — les écarts du banc, tels que figés, dans le rapport."""

    def html(self, **modif):
        res = resultat()
        res.update(modif)
        return html_du_rapport(NU, resultat=res, site=SITE,
                               identite=IDENTITE, styles=STYLES)

    def test_la_note_de_validation_imprime_les_ecarts_du_banc(self):
        from apps.calepinage.services.rapport import nombre_tel_que_servi
        banc = json.loads((RACINE_APP / 'donnees' / 'banc_validation.json')
                          .read_text(encoding='utf-8'))
        page = self.html()
        self.assertIn('Note de validation', page)
        for nom, site in banc['sites'].items():
            self.assertIn(nom.capitalize(), page)
            self.assertIn(nombre_tel_que_servi(
                site['ecart_pvcalc_annuel_pct']), page)
            for valeur in site['ecart_pvcalc_mensuel_pct'].values():
                self.assertIn('>%s<' % nombre_tel_que_servi(valeur), page)

    def test_validation_et_ombrage_suivent_la_langue(self):
        from apps.calepinage.services.documents.libelles_document import libelle
        from apps.calepinage.services.rapport import ombrage, validation
        res = resultat()
        res['validation'] = {'ecart_pct': 3.25, 'tolerance_pct': 5.0,
                             'tolerance_source': 'societe'}
        fr = validation.html_de_section({'resultat': res})
        en = validation.html_de_section({'resultat': res, 'langue': 'en'})
        self.assertIn('Cette étude : écart de 3,25 % contre PVcalc', fr)
        self.assertIn('This study: difference of 3.25 % vs PVcalc', en)
        self.assertIn('Engine total (kWh)', en)
        self.assertNotIn('Total du moteur', en)
        self.assertEqual(libelle('val_informatif', 'fr'),
                         validation.MENTION_ECART_INFORMATIF)
        self.assertIn('informative', en)
        self.assertEqual(libelle('val_non_calcule', 'fr'),
                         validation.NON_CALCULE)
        self.assertEqual(libelle('val_sans_motif', 'fr'),
                         validation.NON_CALCULE_SANS_MOTIF)
        res['ombrage'] = {'par_pan': [{'pan': 'A',
                                       'acces_solaire_moyen_pct': 91.5}]}
        ofr = ombrage.html_de_section({'resultat': res})
        oen = ombrage.html_de_section({'resultat': res, 'langue': 'en'})
        self.assertIn('Accès solaire moyen (%)', ofr)
        self.assertIn('Average solar access (%)', oen)
        self.assertIn('91.5', oen)
        self.assertIn('91,5', ofr)

    def test_la_ligne_de_cette_etude_et_aucun_mot_valide(self):
        page = self.html(validation={
            'ecart_pct': -1.96, 'tolerance_pct': 5.0,
            'tolerance_source': 'réglage société'})
        self.assertIn('-1,96', page)
        self.assertIn('réglage société', page)
        sans = self.html(validation=None)
        self.assertIn('non calculé — lancez la simulation', sans)
        motivee = self.html(validation={
            'ecart_pct': None, 'motif': 'Plusieurs orientations.'})
        self.assertIn('Cette étude : Plusieurs orientations.', motivee)
        self.assertNotIn('lancez la simulation', motivee)
        self.assertNotRegex(page + sans, r'(?i)\bvalidée?s?\b')


class ConsommationEtSectionsOmisesTest(unittest.TestCase):
    """ACAL832 — la consommation servie est imprimée telle quelle ; sans
    consommation, ni section ni ligne « non calculé » à l'annexe."""

    def page(self, res):
        return html_du_rapport(NU, resultat=res, site=SITE,
                               identite=IDENTITE, styles=STYLES,
                               paginer=False)

    def test_la_consommation_servie_est_imprimee_telle_quelle(self):
        from apps.calepinage.services.rapport import energie_kwh_fr
        res = resultat()
        page = self.page(res)
        self.assertIn('data-section="consommation"', page)
        self.assertIn('Consommation et hypothèses', page)
        bloc = res['consommation']
        self.assertIn(energie_kwh_fr(bloc['total_kwh']), page)
        # ACAL1744 — l'origine en mots (« profil_mensuel » → « profil mensuel saisi »).
        from apps.calepinage.services.rapport.consommation import ORIGINES_COURBE
        self.assertIn(ORIGINES_COURBE[bloc['courbe_origine']], page)
        charge = bloc['charges'][0]
        self.assertIn(charge['libelle'].replace("'", '&#x27;'), page)
        self.assertIn(energie_kwh_fr(charge['kwh_an']), page)

    def test_sans_consommation_ni_section_ni_ligne_non_calcule(self):
        res = resultat()
        res['consommation'] = None
        sections = [s['code'] for s in rapport(resultat=res)['sections']]
        self.assertNotIn('consommation', sections)
        page = self.page(res)
        self.assertNotIn('data-section="consommation"', page)
        self.assertNotIn('consommation.total_kwh', page)

    def test_acal1744_mois_en_lettres_et_origine_traduite(self):
        from apps.calepinage.services import courbe_charge
        from apps.calepinage.services.rapport.consommation import ORIGINES_COURBE

        self.assertEqual(set(ORIGINES_COURBE), set(courbe_charge.ORIGINES))
        res = resultat()
        res['consommation']['courbe_origine'] = 'layout'
        res['consommation']['profil_mensuel'] = [{'mois': 1, 'kwh': 800.0},
                                                 {'mois': 12, 'kwh': 900.0}]
        page = self.page(res)
        section = re.search(r'data-section="consommation".*?</section>', page, re.S).group(0)
        self.assertIn('saisie du calepinage', section)
        self.assertNotIn('>layout<', section)
        self.assertIn('<td>Janvier</td>', section)
        self.assertIn('<td>Décembre</td>', section)
        self.assertNotIn('<td class="valeur">12</td>', section)

    def test_acal1744_origine_facture_lead_rendue_profil_de_la_facture(self):
        """ACAL1744 — l'origine d'une courbe tirée de la facture du lead s'écrit « profil de la facture »."""
        res = resultat()
        res['consommation']['courbe_origine'] = 'facture_lead'
        section = re.search(r'data-section="consommation".*?</section>', self.page(res), re.S).group(0)
        self.assertIn('profil de la facture', section)
        self.assertNotIn('facture_lead', section)

    def test_acal378_autoconsommation_et_validation_nomment_les_mois(self):
        """Les mois ne sont plus des numéros 1..12, en français et en anglais."""
        from apps.calepinage.services.rapport import autoconsommation, validation

        par_mois = [{'mois': m, 'consommation_kwh': 100.0 * m,
                     'production_kwh': 90.0, 'autoconsomme_kwh': 50.0,
                     'import_reseau_kwh': 10.0, 'export_reseau_kwh': 5.0}
                    for m in range(1, 13)]
        res = {'autoconsommation': {'par_mois': par_mois}}
        sites = {'site': {'ecart_pvcalc_mensuel_pct': {'1': 1.5, '12': -2.0}}}
        for langue, janvier, decembre, court in (
                ('fr', 'Janvier', 'Décembre', 'janv.'),
                ('en', 'January', 'December', 'Jan.')):
            with self.subTest(langue=langue):
                auto = autoconsommation._bloc_autoconsommation(
                    res['autoconsommation'], langue)
                self.assertIn('<td class="valeur">%s</td>' % janvier, auto)
                self.assertIn(decembre, auto)
                self.assertNotIn('<td class="valeur">12</td>', auto)
                table = validation._table_mensuelle(sites, langue)
                self.assertIn('<td>%s</td>' % court, table)
                self.assertNotIn('<td>12</td>', table)

    def test_acal379_pas_de_point_virgule_apres_un_point(self):
        """Deux hypothèses bout à bout : jamais « .; » (ni « . ; »)."""
        from apps.calepinage.services.rapport.consommation import _charges

        charge = {'libelle': 'Borne', 'kwh_an': 1200.0, 'methode': 'm',
                  'source': 's',
                  'hypotheses': ['Première phrase.', 'Seconde phrase.',
                                 'sans point', 'dernière']}
        html = _charges([charge])
        self.assertNotIn('.;', html)
        self.assertNotIn('. ;', html)
        self.assertIn('Première phrase. Seconde phrase. sans point; dernière',
                      html)

    def test_le_total_s_imprime_a_l_unite(self):
        res = resultat()
        res['consommation']['total_kwh'] = 9600.123
        page = self.page(res)
        self.assertIn('9\u202f600', page)
        self.assertNotIn('600,123', page)


class AucunJargonDansLeRapportTest(unittest.TestCase):
    """ACAL1716 — garde de CLASSE : le rapport remis au client n'imprime
    ni nom de module (``core.…``) ni chemin de données (``a.b.c``, ``a[]``)."""

    CHEMIN = re.compile(r'\w+\.\w+(\.\w+|\[\])')
    MODULE = re.compile(r'core\.')

    def test_acal1716_ni_cle_ni_chemin_ni_module(self):
        from apps.calepinage.services.coffrets import coffrets_dc
        res = resultat()
        res['norme'] = {'applicable': True, 'coefficients': {
            'k_temperature': {'valeur': 0.91, 'reference': 'NF C 15-100',
                              'source': 'noyau'},
            'k_groupement': {'valeur': 0.8, 'reference': '',
                             'source': 'societe'}}}
        omissions = coffrets_dc([{'id': 'c1'}], []).omissions
        self.assertTrue(omissions)
        res['avertissements'] = list(omissions)
        page = html_du_rapport(NU, resultat=res, site=SITE,
                               identite=IDENTITE, styles=STYLES,
                               paginer=False)
        texte = re.sub(r'<style.*?</style>|<[^>]+>', ' ', page, flags=re.S)
        self.assertIn('calcul électrique', texte)
        self.assertIn('aucun coffret DC', texte)
        self.assertEqual(self.CHEMIN.findall(texte), [])
        self.assertIsNone(self.MODULE.search(texte))

    # ACAL1656 — les trois formes que la garde ci-dessus ne voyait pas : un
    # chemin pointé à DEUX segments (« FicheTechnique.x »), un identifiant en
    # soulignés (« dem_pvgis ») et un code de tâche (« CALX146 »).
    DEUX_SEGMENTS = re.compile(r'(?<![\w./@-])[A-Za-z_][A-Za-z0-9_]+\.[A-Za-z_][A-Za-z0-9_]+')
    EN_SOULIGNES = re.compile(r'(?<![\w-])[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+(?![\w-])')
    CODE_TACHE = re.compile(r'(?:ACAL|CALX|CAL)[ -]?\d+')

    @classmethod
    def formes_techniques(cls, texte):
        """Les formes internes lues dans un texte rendu (adresses web exclues :
        une source publiée s'imprime telle quelle)."""
        texte = re.sub(r'https?://\S+', ' ', texte)
        return [m.group(0) for motif in (cls.DEUX_SEGMENTS, cls.EN_SOULIGNES,
                                         cls.CODE_TACHE)
                for m in motif.finditer(texte)]

    def test_acal1656_la_garde_voit_les_trois_formes(self):
        for brut in ('FicheTechnique.degradation_annuelle_pct', 'dem_pvgis',
                     'core.calepinage.soleil (CALX146)', 'niveau_irradiance'):
            with self.subTest(brut=brut):
                self.assertTrue(self.formes_techniques('x %s y' % brut))
        self.assertEqual(self.formes_techniques(
            'Voir https://www.pvsyst.com/help/a_b.html et 1.5 m².an, p.ex.'), [])

    def test_acal1656_aucun_code_interne_sur_le_resultat_reel(self):
        from apps.calepinage.services.etapes.iam import REFERENCE

        res = resultat()
        res['meteo']['horizon'] = {'origine': 'dem_pvgis', 'hauteur_max_deg': 8.5}
        res['avertissements'] = [
            'Non renseigné(s) : FicheTechnique.degradation_annuelle_pct.']
        part_iam = 0.4
        etapes = res['cascade']['etapes']
        etapes.append({
            'etape': 'iam', 'libelle': 'Angle d’incidence', 'perte_pct': part_iam,
            'kwh_avant': 1000.0, 'kwh_apres': 988.0, 'motif_omission': '',
            'source': 'texte', 'reference': REFERENCE,
            'entree': {'modele': 'fresnel'}})
        etapes.append({
            'etape': 'niveau_irradiance', 'libelle': '', 'perte_pct': None,
            'kwh_avant': 988.0, 'kwh_apres': None, 'source': '',
            'motif_omission': 'Champ manquant : « FicheTechnique.degradation_annuelle_pct »'})
        page = html_du_rapport(NU, resultat=res, site=SITE, identite=IDENTITE,
                               styles=STYLES, paginer=False)
        texte = re.sub(r'<style.*?</style>|<[^>]+>', ' ', page, flags=re.S)
        self.assertIn('modèle de terrain de PVGIS', texte)
        self.assertIn('Fresnel', texte)
        self.assertEqual(self.formes_techniques(texte), [])


class PompageTest(unittest.TestCase):
    """ACAL834 — le pompage enregistré, imprimé tel que servi."""

    def page(self, stocke):
        return html_du_rapport(NU, resultat=resultat(), resultat_stocke=stocke,
                               site=SITE, identite=IDENTITE, styles=STYLES,
                               paginer=False)

    def test_acal834_entrees_saisies_et_nom_de_la_pompe_imprimes(self):
        """ACAL834 : le rapport imprime les entrées saisies (heures, débit, réservoir, besoin) et la pompe retenue."""
        page = self.page(copy.deepcopy(POMPAGE_STOCKE))
        for libelle, valeur in (('Heures de pompage par jour', '7,0'),
                                ('Débit souhaité (m³/h)', '8,0'),
                                ('Réservoir (m³)', '60,0'),
                                ('Besoin (m³/jour)', '45,0')):
            self.assertIn('%s</th><td class="valeur">%s' % (libelle, valeur), page)
        self.assertIn('Pompe immergée OSP 30-8', page)

    def test_acal834_hmt_saisie_imprimee_sous_son_libelle(self):
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['entrees']['hmt_saisie'] = 55.5
        page = self.page(stocke)
        self.assertIn('HMT saisie (m)</th><td class="valeur">55,5', page)

    def test_pompage_enregistre_imprime_tel_que_servi(self):
        from datetime import datetime
        from core.dates import TZ_METIER
        # B-1 : l'instant attendu vient de la m\u00eame conversion de fuseau (le
        # Maroc est \u00e0 UTC+0 avec le tzdata \u00e9pingl\u00e9, UTC+1 avec un tzdata ancien).
        instant = datetime.fromisoformat(
            POMPAGE_STOCKE['pompage_dernier']['enregistre_le']
        ).astimezone(TZ_METIER).strftime('%d/%m/%Y %H:%M')
        page = self.page(copy.deepcopy(POMPAGE_STOCKE))
        self.assertIn('data-section="pompage"', page)
        for attendu in ('62,4', '49,6', '4,8', '8,2', '4,0',
                        'Variateur VEICHI', '1\u202f441,3', '1\u202f330,1',
                        'PVGIS, calcul\u00e9e au point du site',
                        '103,3', '95,3', '1,3', instant):
            self.assertIn(attendu, page)
        # Lot 22 (reprise restes) : le code brut de la source d'irradiation
        # n'est jamais imprim\u00e9 (le PDF dit la source en mots, comme l'\u00e9cran).
        self.assertNotIn('pvgis_live', page)
        # B-3 : le code brut de la source de la HMT n'est jamais imprim\u00e9.
        self.assertNotIn('calculee', page)
        self.assertIn('calcul\u00e9e', page)

    def test_reserves_des_volumes_lisibles_sans_cle_ni_formule(self):
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['avertissements'] = ['m\u00eame r\u00e9serve de test']
        stocke['pompage_dernier']['volumes']['warnings'] = [
            'm\u00eame r\u00e9serve de test',
            'repli : d\u00e9bit \u00d7 heures de pompage du r\u00e9glage soci\u00e9t\u00e9 '
            '(agricole_pump_hours), sans profil PVGIS',
            'vitesse relative n = min(1, (P/P_plaque)^(1/3)) : hypoth\u00e8se '
            'P \u221d n\u00b3 (lois de similitude) \u2014 estimation',
            'cl\u00e9_technique_inconnue fournisseur_x']
        page = self.page(stocke)
        self.assertNotIn('agricole_pump_hours', page)
        self.assertNotIn('P_plaque', page)
        self.assertNotIn('fournisseur_x', page)
        self.assertEqual(page.count('m\u00eame r\u00e9serve de test'), 1)
        self.assertIn('heures de pompage habituelles', page)
        self.assertNotIn('1\u202f607,2', page)  # février plat : PVGIS prime

    # Lot 22 — toute réserve que le calcul peut émettre a sa phrase anglaise.
    VUE_POMPAGE = (  # littéraux de views/pompage.py (la vue n'est pas appelable ici)
        'aucune pompe à courbe ne délivre le débit demandé à cette HMT — '
        'aucun m³/jour n’est publié (une pompe sans courbe ne produit '
        'jamais de volume chiffré)',
        'aucune pompe à courbe chiffrée ne délivre le débit demandé à cette '
        'HMT — aucun m³/jour n’est publié (une pompe sans courbe ne produit '
        'jamais de volume chiffré)',
        '2 chaîne(s) de 5 modules ne font pas les 12 modules posés de la '
        'variante retenue',
    )

    # Note interne du catalogue (views/pompage.py, ACAL1267) : à l'écran de
    # l'équipe seulement, jamais dans le PDF remis au client.
    NOTE_SANS_PRIX = ('des pompes conviennent mais n’ont pas de prix renseigné : '
                      'Pompe A, Pompe B')
    # Restes-b 4 — notes INTERNES du catalogue (views/pompage.py) : aucun
    # variateur assez puissant, pompes de l'autre tension. À l'écran de
    # l'équipe (onglet Pompage) seulement, jamais dans le PDF.
    NOTES_CATALOGUE = (
        'aucun variateur du catalogue n’atteint la puissance de la pompe '
        'retenue — aucun variateur sous-dimensionné n’est proposé à sa place',
        'des pompes compatibles existent dans l’autre tension '
        'd’alimentation : vérifiez le choix mono/triphasé',
    )

    def reserves_emises(self):
        from apps.calepinage.services.pompage import hmt_du_puits, volumes_mensuels
        from core.pompage.volumes import pumping_cycle_yield
        courbe = {'hmt_m': [10, 40], 'debits_m3h': [5, 2]}
        jour = [0.0] * 6 + [200.0, 600.0, 900.0, 600.0, 200.0] + [0.0] * 13
        vrai = [list(jour) for _ in range(12)]
        emises = []
        for kw in (dict(debit_hmt_m3h=0),
                   dict(debit_hmt_m3h=3, profils_horaires=None),
                   dict(debit_hmt_m3h=3, profils_horaires=None, pumping_hours=6),
                   dict(debit_hmt_m3h=3, profils_horaires=vrai, kwc=None,
                        p_plaque_kw=None),
                   dict(debit_hmt_m3h=3, profils_horaires=vrai, kwc=3,
                        p_plaque_kw=2, hmt_m=20, courbe_pompe=None),
                   dict(debit_hmt_m3h=3, profils_horaires=vrai, kwc=3,
                        p_plaque_kw=2, courbe_pompe=courbe, hmt_m=20),
                   dict(debit_hmt_m3h=3, profils_horaires=vrai, kwc=3,
                        p_plaque_kw=2, courbe_pompe=courbe, hmt_m=None)):
            emises += volumes_mensuels(**kw)['warnings']
        emises += pumping_cycle_yield(
            debit_hmt_m3h=3, hourly_irradiance=[0.0] * 24)['warnings']
        emises += pumping_cycle_yield(
            debit_hmt_m3h=3, hourly_irradiance=[0.0, 5.0, 9.0])['warnings']
        alertes = hmt_du_puits(
            debit_m3h=5, niveau_statique_m=20, niveau_dynamique_m=30,
            longueur_tuyauterie_m=100, diametre_interieur_mm=50,
            materiau_conduite='inox', hauteur_refoulement_m=5)['alertes']
        emises += [a['message'] for a in alertes]
        return [e for e in emises if e] + list(self.VUE_POMPAGE)

    def test_toute_reserve_emise_est_traduite_en_anglais(self):
        from apps.calepinage.services.rapport.pompage import _avertissement_lisible
        emises = self.reserves_emises()
        self.assertGreaterEqual(len(emises), 12)
        for texte in emises:
            with self.subTest(texte=texte):
                en = _avertissement_lisible(texte, 'en')
                self.assertTrue(en, 'réserve omise')
                self.assertIsNone(re.search(
                    '[éèêàçùô’]| des | la | le | du | est ', en),
                    'réserve non traduite : %r' % en)
                self.assertTrue(_avertissement_lisible(texte, 'fr'))

    def test_le_pdf_du_client_ne_parle_jamais_du_prix_manquant_au_catalogue(self):
        # R70 — « des pompes conviennent mais n'ont pas de prix renseigné » et les
        # noms de fiches sont une note interne : omise du PDF, en français comme
        # en anglais ; seule la phrase neutre « aucune pompe retenue » reste.
        from apps.calepinage.services.rapport import pompage
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['avertissements'] = [
            'aucune pompe à courbe chiffrée ne délivre le débit demandé à cette '
            'HMT — aucun m³/jour n’est publié (une pompe sans courbe ne produit '
            'jamais de volume chiffré)',
            self.NOTE_SANS_PRIX]
        for langue, neutre in (
                ('fr', "Aucune pompe n'est retenue pour ce débit"),
                ('en', 'No pump is selected for this flow')):
            with self.subTest(langue=langue):
                page = pompage.html_de_section(
                    {'resultat_stocke': stocke, 'langue': langue})
                self.assertIn(neutre.replace("'", '&#x27;'), page)
                for interdit in ('Pompe A', 'Pompe B', 'prix', 'price',
                                 'catalogue', 'chiffrée', 'priced',
                                 'prix_achat'):
                    self.assertNotIn(interdit, page)
        self.assertEqual(pompage._avertissement_lisible(self.NOTE_SANS_PRIX), '')
        self.assertEqual(
            pompage._avertissement_lisible(self.NOTE_SANS_PRIX, 'en'), '')

    def test_le_pdf_du_client_ne_parle_jamais_des_variateurs_ni_des_pompes_du_catalogue(self):
        # Restes-b 4 — « aucun variateur du catalogue… » et « des pompes
        # compatibles existent dans l'autre tension… » sont des notes internes :
        # omises du PDF en français comme en anglais (même mécanisme que R70).
        # Le tableau du matériel ne porte plus de ligne « variateur insuffisant »
        # (elle disait toujours « non ») : la réserve reste à l'écran du vendeur.
        from apps.calepinage.services.rapport import pompage
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['avertissements'] = list(self.NOTES_CATALOGUE)
        for langue, ligne in (('fr', 'Variateur'), ('en', 'Drive')):
            with self.subTest(langue=langue):
                page = pompage.html_de_section(
                    {'resultat_stocke': stocke, 'langue': langue})
                for interdit in ('variateur du catalogue', 'catalogue',
                                 'autre tension', 'other supply voltage',
                                 'catalogue drive', 'undersized',
                                 'sous-dimensionné', 'Un variateur adapté',
                                 'A suitable drive', 'variateurs proposés',
                                 'drives offered', 'Variateur insuffisant',
                                 'Insufficient drive'):
                    self.assertNotIn(interdit, page)
                self.assertIn(ligne, page)
        for note in self.NOTES_CATALOGUE:
            self.assertEqual(pompage._avertissement_lisible(note), '')
            self.assertEqual(pompage._avertissement_lisible(note, 'en'), '')

    def test_la_source_d_irradiation_est_dite_en_mots_jamais_par_son_code(self):
        # Lot 22 (reprise restes) — même mots que l'écran ; la distance de la
        # ville de référence est la seule valeur reprise du code ; un code
        # inconnu omet la ligne au lieu de l'imprimer brut.
        from apps.calepinage.services.rapport import pompage
        cas = (
            ('pvgis_live', 'PVGIS, calculée au point du site',
             'PVGIS, computed at the site location'),
            ('pvgis_ville:agadir', 'PVGIS, table de la ville du site',
             'PVGIS, table for the site&#x27;s town'),
            ('pvgis_ville_proche:bouznika~45km',
             'PVGIS, ville de référence la plus proche (à 45 km)',
             'PVGIS, nearest reference town (45 km away)'),
            ('code_inconnu_x', None, None),
        )
        for code, fr, en in cas:
            for langue, attendu in (('fr', fr), ('en', en)):
                with self.subTest(code=code, langue=langue):
                    stocke = copy.deepcopy(POMPAGE_STOCKE)
                    stocke['pompage_dernier']['volumes']['source_irradiation'] = code
                    page = pompage.html_de_section(
                        {'resultat_stocke': stocke, 'langue': langue})
                    for brut in ('pvgis_', 'code_inconnu', '~45km', 'bouznika',
                                 'agadir'):
                        self.assertNotIn(brut, page)
                    if attendu:
                        self.assertIn(attendu, page)
                    else:
                        self.assertNotIn("Source d'irradiation", page)
                        self.assertNotIn('Irradiation source', page)

    def test_reserve_inconnue_jamais_imprimee_en_francais_dans_le_pdf_anglais(self):
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['avertissements'] = ['réserve inconnue du service']
        from apps.calepinage.services.rapport import pompage
        page = pompage.html_de_section(
            {'resultat_stocke': stocke, 'langue': 'en'})
        self.assertNotIn('réserve inconnue', page)
        self.assertIn('see the French', page)

    def test_horodatage_lisible_et_reserves_des_volumes_imprimees(self):
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['volumes']['warnings'] = ['réserve des volumes de test']
        page = self.page(stocke)
        self.assertNotIn('2026-11-21T10:15', page)
        self.assertIn('réserve des volumes de test', page)

    def test_volumes_nuls_aucun_m3_imprime(self):
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['volumes'] = None
        page = self.page(stocke)
        self.assertIn('Volumes mensuels : non calculés', page)
        self.assertNotIn('1\u202f441,3', page)

    def test_lot66_serie_mensuelle_non_calculee_dit_sa_cause_sans_les_douze_mois_plats(self):
        """Lot 66 — sans série physique (aucune variante retenue : kWc inconnu), la section n'imprime pas douze volumes
        plats identiques ni leur couverture : « Volumes mensuels : non calculés — <cause> », la cause une seule fois."""
        from apps.calepinage.services.rapport.pompage import _n
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        volumes = stocke['pompage_dernier']['volumes']
        cause = 'kWc du champ ou puissance de plaque de la pompe inconnus — production heure par heure non calculée'
        volumes.update(m3_mois_pvgis=None, motif_mensuel=cause, warnings=[cause])
        stocke['pompage_dernier']['besoin'] = {'couverture_pct_mois': [192.9] * 12}
        page = self.page(stocke)
        self.assertIn('Volumes mensuels : non calculés — %s' % cause, page)
        self.assertEqual(page.count(cause), 1)
        self.assertNotIn(_n(volumes['m3_mois_plat'][0], 'fr'), page)
        self.assertNotIn('192,9', page)
        # le geste de l'équipe (« retenez une variante ») devient un fait pour le client, jamais une consigne
        from apps.calepinage.views.pompage import SANS_VARIANTE
        volumes.update(motif_mensuel=SANS_VARIANTE, warnings=[SANS_VARIANTE])
        page = self.page(stocke)
        self.assertIn('Volumes mensuels : non calculés — la puissance du champ solaire n’est pas encore arrêtée.', page)
        self.assertNotIn('retenez', page)
        # les mois à 0 m³ nommés : en anglais une phrase anglaise, jamais le français ni la réserve générique
        from apps.calepinage.services.rapport.pompage import _avertissement_lisible
        mention = ('0 m³ en juin : à la puissance solaire de ce mois, la hauteur à élever dépasse le point d’arrêt de '
                   'la pompe (elle ne monte plus l’eau)')
        self.assertEqual(_avertissement_lisible(mention, 'fr'), mention)
        self.assertIn('cut-off point', _avertissement_lisible(mention, 'en'))

    def test_lot69_point_au_dessus_du_souhaite_et_couverture_au_dessus_de_cent_dits_en_une_phrase(self):
        """Lot 69 (ACAL834 passe 1) — un point de fonctionnement à 20 m³/h pour 12 souhaités et une couverture à
        281 % se lisent comme des erreurs : une phrase dit la règle de choix et le sens de la couverture, sans
        aucun chiffre nouveau. Point égal au souhaité, couverture sous 100 % : aucune des deux phrases."""
        from apps.calepinage.services.rapport import pompage
        regle = 'la plus petite pompe compatible dont la courbe atteint au moins le débit souhaité'
        sens = 'Une couverture au-dessus de 100 % veut dire'
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        bloc = stocke['pompage_dernier']
        bloc['entrees']['debit_souhaite_m3h'] = 12.0
        bloc['pompe']['point_fonctionnement']['debit_m3h'] = 20.0
        bloc['besoin']['couverture_pct_mois'] = [281.3] * 12
        page = pompage.html_de_section({'resultat_stocke': stocke, 'langue': 'fr'})
        self.assertIn(regle, page)
        self.assertIn(sens, page)
        anglais = pompage.html_de_section({'resultat_stocke': stocke, 'langue': 'en'})
        self.assertIn('smallest compatible pump', anglais)
        self.assertIn('coverage above 100%', anglais)
        self.assertNotIn(regle, anglais)
        bloc['pompe']['point_fonctionnement']['debit_m3h'] = 12.0
        bloc['besoin']['couverture_pct_mois'] = [95.0] * 12
        page = pompage.html_de_section({'resultat_stocke': stocke, 'langue': 'fr'})
        self.assertNotIn(regle, page)
        self.assertNotIn(sens, page)
        # sans série mensuelle, la couverture n'est pas imprimée : sa phrase non plus.
        bloc['besoin']['couverture_pct_mois'] = [281.3] * 12
        bloc['volumes']['m3_mois_pvgis'] = None
        self.assertNotIn(sens, pompage.html_de_section({'resultat_stocke': stocke, 'langue': 'fr'}))

    def test_sans_enregistrement_la_section_est_absente(self):
        for stocke in ({}, {'pompage_dernier': {}}, None):
            with self.subTest(stocke=stocke):
                codes = [s['code'] for s in rapport(
                    resultat_stocke=stocke)['sections']]
                self.assertNotIn('pompage', codes)
                self.assertNotIn('data-section="pompage"',
                                 self.page(stocke))

    def test_un_volume_arrondi_est_detecte(self):
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['volumes']['m3_mois_pvgis'][0] = 1441.0
        self.assertNotIn('1\u202f441,3', self.page(stocke))


class RapportDePompageTest(unittest.TestCase):
    """Décision fondateur 6 (27/11/2026) — le rapport d'un calepinage de
    POMPAGE (conception du marché agricole) n'imprime ni production ni
    autoconsommation : il garde débit, HMT et volume par jour. Tout autre
    calepinage rend le rapport d'aujourd'hui, octet pour octet."""

    CONCEPTION = 'apps.calepinage.services.devis_retenu.conception_du_calepinage'

    def page(self, marche, res=None):
        with mock.patch(self.CONCEPTION, return_value={'marche': marche}):
            return html_du_rapport(
                NU, resultat=res or resultat(),
                resultat_stocke=copy.deepcopy(POMPAGE_STOCKE), site=SITE,
                identite=IDENTITE, styles=STYLES, paginer=False)

    @staticmethod
    def texte(page):
        page = re.sub(r'<style.*?</style>', ' ', page, flags=re.S)
        return re.sub(r'<[^>]+>', ' ', page)

    def resultat_de_pompe(self):
        res = resultat()
        res['batterie'] = None  # une composition de pompage n'a pas de batterie
        return res

    def test_ni_production_ni_autoconsommation_dans_le_texte(self):
        from apps.calepinage.services.rapport import (energie_kwh_fr,
                                                      nombre_tel_que_servi)
        res = self.resultat_de_pompe()
        texte = self.texte(self.page('agricole', res))
        # « Date de production » de la page de garde est la date d'édition du
        # document, pas une énergie : c'est la seule occurrence admise.
        texte = texte.replace('Date de production', 'Date d’édition')
        self.assertNotRegex(texte, r'(?i)production|autoconsomm|productible')
        total = res['production']['total']
        energie = res['autoconsommation']['energie']
        for chiffre in (total['p50_kwh'], total['p90_kwh'],
                        total['specific_yield_kwh_kwc'],
                        energie['production_brute_kwh'],
                        energie['export_reseau_kwh']):
            with self.subTest(chiffre=chiffre):
                self.assertNotIn(nombre_tel_que_servi(chiffre), texte)
                self.assertNotIn(energie_kwh_fr(chiffre), texte)

    def test_les_sections_de_production_sont_omises(self):
        with mock.patch(self.CONCEPTION, return_value={'marche': 'agricole'}):
            codes = [s['code'] for s in rapport()['sections']]
        for code in ('production', 'autoconsommation', 'validation'):
            self.assertNotIn(code, codes)
        self.assertIn('pompage', codes)

    def synthese(self, volumes):
        stocke = copy.deepcopy(POMPAGE_STOCKE)
        stocke['pompage_dernier']['volumes'] = volumes
        with mock.patch(self.CONCEPTION, return_value={'marche': 'agricole'}):
            page = html_du_rapport(NU, resultat=self.resultat_de_pompe(),
                                   resultat_stocke=stocke, site=SITE,
                                   identite=IDENTITE, styles=STYLES,
                                   paginer=False)
        return re.search(r'data-section="synthese".*?</section>', page,
                         re.S).group(0)

    def test_la_synthese_garde_debit_hmt_et_renvoie_aux_volumes(self):
        synthese = self.synthese(
            copy.deepcopy(POMPAGE_STOCKE['pompage_dernier']['volumes']))
        for attendu in ('8,2 m³/h', '62,4 m<'):
            self.assertIn(attendu, synthese)
        self.assertNotIn('Onduleurs', synthese)

    def test_plafond_atteint_aucun_m3_jour_plat(self):
        """Revue 12 — le calcul PLAT (débit × heures) ignore le plafond du
        forage : jamais imprimé quand le plafond est atteint."""
        volumes = copy.deepcopy(POMPAGE_STOCKE['pompage_dernier']['volumes'])
        self.assertTrue(volumes['plafond_atteint'])
        synthese = self.synthese(volumes)
        self.assertNotIn('57,4', synthese)
        self.assertIn('plafond du forage atteint', synthese)
        self.assertIn('section Pompage', synthese)
        # même sans série physique : le plat n'est pas imprimé non plus.
        volumes['m3_mois_pvgis'] = None
        self.assertNotIn('57,4', self.synthese(volumes))

    def test_serie_physique_servie_la_synthese_renvoie_a_la_section(self):
        """La section Pompage imprime la série physique d'abord : la synthèse
        n'imprime pas un autre chiffre (le plat), elle y renvoie."""
        volumes = copy.deepcopy(POMPAGE_STOCKE['pompage_dernier']['volumes'])
        volumes['plafond_atteint'] = False
        synthese = self.synthese(volumes)
        self.assertNotIn('57,4', synthese)
        self.assertIn('section Pompage', synthese)

    def test_plafond_non_atteint_sans_serie_physique_plat_etiquete(self):
        """Seul le plat est servi : la section imprime m3_mois_plat (= m³/jour
        plat × jours) ; la synthèse imprime le m³/jour plat, étiqueté."""
        volumes = copy.deepcopy(POMPAGE_STOCKE['pompage_dernier']['volumes'])
        volumes.update(plafond_atteint=False, m3_mois_pvgis=None)
        synthese = self.synthese(volumes)
        self.assertIn('Volume pompé par jour (calcul plat : débit × heures '
                      'de pompage)</th><td>57,4 m³/jour', synthese)
        self.assertAlmostEqual(volumes['m3_mois_plat'][0],
                               volumes['m3_jour_plat'] * 31, places=0)

    def test_sans_volume_servi_aucun_m3_jour(self):
        res = self.resultat_de_pompe()
        with mock.patch(self.CONCEPTION, return_value={'marche': 'agricole'}):
            stocke = copy.deepcopy(POMPAGE_STOCKE)
            stocke['pompage_dernier']['volumes'] = None
            page = html_du_rapport(NU, resultat=res, resultat_stocke=stocke,
                                   site=SITE, identite=IDENTITE,
                                   styles=STYLES, paginer=False)
        self.assertNotIn('57,4', page)
        self.assertIn('Volume pompé par jour</th><td>non calculé', page)

    def test_un_autre_marche_rend_le_rapport_d_aujourd_hui(self):
        aujourd_hui = html_du_rapport(
            NU, resultat=resultat(),
            resultat_stocke=copy.deepcopy(POMPAGE_STOCKE), site=SITE,
            identite=IDENTITE, styles=STYLES, paginer=False)
        for marche in ('residentiel', 'commercial', 'industriel', None):
            with self.subTest(marche=marche):
                self.assertEqual(self.page(marche), aujourd_hui)
        self.assertIn('Production annuelle P50', aujourd_hui)


class HorsReseauTest(unittest.TestCase):
    """ACAL833 — défaillance, pire mois et banque ; omise si raccordé."""

    BLOC = {
        'defaillance_kwh': 250.0, 'heures_defaillantes': 96,
        'taux_defaillance': 0.026, 'mois_le_plus_defavorable': 12,
        'par_mois': [{'mois': 11, 'defaillance_kwh': 8.0,
                      'heures_defaillantes': 3},
                     {'mois': 12, 'defaillance_kwh': 40.0,
                      'heures_defaillantes': 9}],
        'soc_minimal_pct': 18.4,
        'banque': {'capacite_utile_kwh': 10.0, 'capacite_nominale_kwh': 11.1,
                   'jours_autonomie': 2.0, 'dod_pct': 90.0,
                   'source_dod': 'fiche'},
        'mentions': ['Mention servie du bloc.'],
        'quantiles_publiables': False,
        'motif_quantiles': 'Aucun quantile P75/P90 hors réseau.',
        'motif_absence': '',
    }

    def page(self, res):
        return html_du_rapport(NU, resultat=res, site=SITE,
                               identite=IDENTITE, styles=STYLES,
                               paginer=False)

    def test_hors_reseau_imprime_defaillance_pire_mois_et_banque(self):
        res = resultat()
        res['hors_reseau'] = copy.deepcopy(self.BLOC)
        page = self.page(res)
        self.assertIn('data-section="hors_reseau"', page)
        for attendu in ('>250<', '18,4', '11,1', 'fiche',
                        'Mention servie du bloc.',
                        'Aucun quantile P75/P90 hors réseau.'):
            self.assertIn(attendu, page)
        # ACAL1744 — le mois en lettres, jamais son numéro.
        self.assertIn('Décembre (mois le plus défavorable)', page)
        self.assertNotIn('Novembre (mois le plus défavorable)', page)
        self.assertNotIn('12 (mois le plus défavorable)', page)
        # Un manque sous 1 kWh ne s'imprime jamais « 0 ».
        res['hors_reseau']['defaillance_kwh'] = 0.4
        self.assertIn('>&lt; 1<', self.page(res))

    def test_acal1744_tableau_mensuel_nomme_les_douze_mois(self):
        """ACAL1744 — le tableau mensuel Hors réseau ne porte plus 1…12 : douze mois en lettres."""
        mois = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet',
                'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
        res = resultat()
        bloc = copy.deepcopy(self.BLOC)
        bloc['par_mois'] = [{'mois': m, 'defaillance_kwh': float(m), 'heures_defaillantes': m}
                            for m in range(1, 13)]
        res['hors_reseau'] = bloc
        section = re.search(r'data-section="hors_reseau".*?</section>', self.page(res), re.S).group(0)
        tableau = re.search(r'<table class="hors-reseau generique"><tr><th>Mois.*?</table>', section, re.S).group(0)
        entetes = re.findall(r'<tr[^>]*><th>(.*?)</th>', tableau)[1:]
        self.assertEqual(len(entetes), 12)
        attendus = mois[:11] + ['Décembre' + (re.search(r'Décembre(.*)$', entetes[11]).group(1))]
        self.assertEqual(entetes, attendus)
        self.assertIn('mois le plus défavorable', entetes[11])
        for nom in mois:
            self.assertIn(nom, ''.join(entetes))
        for entete in entetes:
            self.assertFalse(re.match(r'\d', entete), entete)

    def test_acal_formats_mentions_et_jours_en_francais(self):
        """D6 — les mentions composées par le calcul (``str`` d'un flottant :
        « 98.0 % », « 61237.2 kWh sur 3652.0 jour(s) ») et le nombre de jours
        d'autonomie s'impriment au format français : virgule, milliers
        groupés, ni « .0 » ni « ,0 » pour un nombre rond. Aucun nombre à point
        ne reste dans la section en français."""
        from apps.calepinage.services.rapport import hors_reseau
        res = resultat()
        bloc = copy.deepcopy(self.BLOC)
        bloc['mentions'] = [
            'Banque majorée du rendement aller-retour publié (98.0 %).',
            'La consommation journalière est DÉRIVÉE de la courbe de charge '
            'assemblée (61237.2 kWh sur 3652.0 jour(s)), jamais saisie.',
            'Un taux de 0.026 reste décimal et la version 1.2.3 reste intacte.']
        bloc['banque']['jours_autonomie'] = 2.0
        res['hors_reseau'] = bloc
        fr = hors_reseau.html_de_section({'resultat': res})
        self.assertIn('rendement aller-retour publié (98 %)', fr)
        self.assertIn('61\u202f237,2 kWh sur 3\u202f652 jour(s)', fr)
        self.assertIn('0,026', fr)
        self.assertIn('1.2.3', fr)
        self.assertIn('<td class="valeur">2</td>', fr)
        sans_version = fr.replace('1.2.3', '')
        self.assertIsNone(re.search(r'\d\.\d', sans_version), sans_version)
        en = hors_reseau.html_de_section({'resultat': res, 'langue': 'en'})
        self.assertIn('(98 %)', en)
        self.assertIn('61,237.2 kWh sur 3,652 jour(s)', en)

    def test_acal_liste_generique_formatee_par_la_langue(self):
        """Une liste de nombres de la section générique passe par le
        formateur de langue, jamais par le ``str`` d'un flottant."""
        from apps.calepinage.services import rapport as paquet
        html = paquet._bloc_generique('serie', [1.5, 2.25, 'a<b'], 'fr')
        self.assertIn('1,5, 2,25, a&lt;b', html)
        self.assertNotIn('1.5', html)

    def test_hors_reseau_et_pompage_suivent_la_langue(self):
        from apps.calepinage.services.rapport import hors_reseau, pompage
        res = resultat()
        res['hors_reseau'] = copy.deepcopy(self.BLOC)
        fr = hors_reseau.html_de_section({'resultat': res})
        en = hors_reseau.html_de_section({'resultat': res, 'langue': 'en'})
        self.assertIn('December (worst month)', en)
        self.assertIn('Nominal capacity (kWh)', en)
        self.assertIn('>250<', en)
        self.assertNotIn('Défaillance', en)
        self.assertIn('Décembre (mois le plus défavorable)', fr)
        self.assertIn('>250<', fr)
        contexte = {'resultat_stocke': copy.deepcopy(POMPAGE_STOCKE)}
        pfr = pompage.html_de_section(contexte)
        pen = pompage.html_de_section(dict(contexte, langue='en'))
        self.assertIn('HMT retenue (m)', pfr)
        self.assertIn('Selected TDH (m)', pen)
        self.assertNotIn('HMT retenue', pen)
        self.assertIn('<th>Feb.</th>', pen)
        self.assertIn('<th>févr.</th>', pfr)

    def test_raccorde_la_section_est_absente(self):
        res = resultat()
        res['hors_reseau'] = dict(self.BLOC, defaillance_kwh=None)
        sections = [s['code'] for s in rapport(resultat=res)['sections']]
        self.assertNotIn('hors_reseau', sections)
        page = self.page(res)
        self.assertNotIn('data-section="hors_reseau"', page)
        self.assertNotIn('hors_reseau.defaillance_kwh', page)


class PhotosSiteTest(unittest.TestCase):
    """ACAL759 — les photos déposées, légendées et datées, dans le rapport."""

    PNG = 'data:image/png;base64,iVBORw0KGgo='
    DEUX = [
        {'genre': 'drone', 'legende': 'Toiture nord',
         'prise_le': '2026-09-01', 'url': PNG},
        {'genre': 'sol', 'legende': '', 'prise_le': '2026-09-03', 'url': PNG},
    ]

    def html(self, photos):
        return html_du_rapport(NU, resultat=resultat(), site=SITE,
                               identite=IDENTITE, styles=STYLES,
                               photos=photos, paginer=False)

    def test_deux_photos_deux_figures_dans_l_ordre_servi(self):
        page = self.html(self.DEUX)
        self.assertEqual(page.count('<figure class="photo-site">'), 2)
        self.assertLess(page.index('Toiture nord — 2026-09-01'),
                        page.index('sol — 2026-09-03'))

    def test_aucune_photo_dit_la_phrase(self):
        page = self.html([])
        self.assertIn('Aucune photo du site déposée pour ce calepinage.',
                      page)
        self.assertNotIn('<figure', page)

    def test_octets_illisibles_disent_image_indisponible(self):
        page = self.html([dict(self.DEUX[0], url='')])
        self.assertIn('Image indisponible.', page)
        self.assertNotIn('<img', page)

    def test_la_section_suit_le_site_et_la_meteo(self):
        page = self.html(self.DEUX)
        self.assertLess(page.index('Site et source météo'),
                        page.index('Photos du site'))


class AutoconsommationTest(unittest.TestCase):
    """ACAL757 — taux, bilan d'énergie, batterie et mois, tels que servis."""

    def section(self, res):
        from apps.calepinage.services.rapport import autoconsommation
        return autoconsommation.html_de_section({'resultat': res})

    def test_imprime_les_valeurs_de_l_exemple_du_contrat(self):
        from apps.calepinage.services.rapport import energie_kwh_fr
        res = resultat()
        page = self.section(res)
        for taux in ('62,0 %', '71,0 %', '58,0 %'):
            self.assertIn(taux, page)
        energie = res['autoconsommation']['energie']
        for cle in ('production_brute_kwh', 'export_reseau_kwh'):
            self.assertIn('>%s<' % energie_kwh_fr(energie[cle]), page)
        from html import escape
        # Le code interne de la règle ne s'imprime jamais.
        definition = res['autoconsommation']['definition']
        self.assertIn('(règle COUV-AUTO)', definition)
        self.assertIn(escape(definition.replace(' (règle COUV-AUTO)', '')),
                      page)
        self.assertNotIn('COUV-AUTO', page)
        self.assertIn('96', page)  # heures écrêtées du plafond
        total = res['batterie']['total']
        self.assertIn('>%s<' % energie_kwh_fr(total['energie_stockee_kwh']),
                      page)
        self.assertIn('>%s<' % energie_kwh_fr(
            total['energie']['pertes_batterie_kwh']), page)
        self.assertIn('BAT-ESSAI-1', page)

    def test_autoconsommation_et_consommation_suivent_la_langue(self):
        from apps.calepinage.services.rapport import (autoconsommation,
                                                      consommation)
        res = resultat()
        res['consommation']['courbe_origine'] = 'layout'
        res['consommation']['profil_mensuel'] = [{'mois': 1, 'kwh': 800.5}]
        auto_fr = autoconsommation.html_de_section({'resultat': res})
        auto_en = autoconsommation.html_de_section(
            {'resultat': res, 'langue': 'en'})
        self.assertIn('Taux de couverture', auto_fr)
        self.assertIn('Coverage rate', auto_en)
        self.assertNotIn('Taux de couverture', auto_en)
        self.assertIn('Self-consumed (kWh)', auto_en)
        self.assertIn('Battery totals', auto_en)
        vide = autoconsommation.html_de_section(
            {'resultat': {}, 'langue': 'en'})
        self.assertIn('Self-consumption not calculated: run the simulation',
                      vide)
        cons_fr = consommation.html_de_section({'resultat': res})
        cons_en = consommation.html_de_section(
            {'resultat': res, 'langue': 'en'})
        self.assertIn('saisie du calepinage', cons_fr)
        self.assertIn('layout entry', cons_en)
        self.assertIn('<td>January</td>', cons_en)
        # D5 — une énergie s'écrit à l'unité, dans les deux langues.
        for page in (cons_en, cons_fr):
            self.assertIn('>801<', page)
            self.assertNotRegex(page, r'800[.,]5')

    def test_douze_lignes_mensuelles(self):
        res = resultat()
        page = self.section(res)
        self.assertEqual(len(res['autoconsommation']['par_mois']), 12)
        # ACAL378 (09dd9ca49) — chaque ligne nomme son mois en lettres, plus
        # son numéro : les DOUZE lignes sont là, dans l'ordre du résultat.
        noms = ('Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
                'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre',
                'Décembre')
        positions = []
        for mois in res['autoconsommation']['par_mois']:
            cellule = '<td class="valeur">%s</td>' % noms[mois['mois'] - 1]
            self.assertEqual(page.count(cellule), 1, cellule)
            positions.append(page.index(cellule))
        self.assertEqual(positions, sorted(positions))
        # en-tête + 12 lignes dans la table mensuelle
        self.assertIn('Autoconsommée (kWh)', page)

    def test_un_motif_d_absence_remplace_les_tables(self):
        res = resultat()
        res['autoconsommation'] = {'motif_absence': 'Aucune courbe de charge.'}
        page = self.section(res)
        self.assertIn('Aucune courbe de charge.', page)
        self.assertNotIn('Taux de couverture', page)

    def test_un_taux_absent_n_est_jamais_un_zero(self):
        res = resultat()
        res['autoconsommation']['taux_autonomie'] = None
        page = self.section(res)
        # « Taux d'autonomie » est masculin : « non calculé », pas « calculée ».
        self.assertIn('<td class="valeur">non calculé</td>', page)
        self.assertNotIn('<td class="valeur">non calculée</td>', page)
        self.assertNotIn('0,0 %', page)

    def test_un_taux_n_est_pas_arrondi_a_l_entier(self):
        res = resultat()
        res['autoconsommation']['taux_couverture'] = 0.7123
        self.assertIn('71,2 %', self.section(res))  # lot 69 D5 : une décimale
        self.assertNotIn('71,23', self.section(res))


class SyntheseTest(unittest.TestCase):
    """ACAL756 — la page de chiffres clés, lue dans le résultat servi."""

    def synthese(self, res):
        from apps.calepinage.services.rapport import synthese
        return synthese.html_de_section({'resultat': res})

    def test_imprime_les_chiffres_de_l_exemple_du_contrat(self):
        from apps.calepinage.services.rapport import energie_kwh_fr, puissance_kwc_fr
        res = resultat()
        page = self.synthese(res)
        total = res['production']['total']
        # D5 : kWh en entier, kWc à deux décimales au plus ; la valeur imprimée vient de la valeur servie.
        self.assertIn(energie_kwh_fr(total['p50_kwh']), page)
        self.assertIn(energie_kwh_fr(total['p90_kwh']), page)
        self.assertIn(puissance_kwc_fr(res['pose']['kwc']), page)
        self.assertIn('71,0 %', page)  # taux_couverture 0.71 x 100
        self.assertIn('aucun contrôle non conforme', page)
        self.assertLessEqual(page.count('<tr>'), 12)

    def test_acal756_chaque_ligne_lit_sa_grandeur_servie(self):
        """ACAL756 — chaque ligne de la synthèse lit SA grandeur (valeurs de
        l'exemple du contrat) : une ligne qui lirait la grandeur voisine
        (autoconsommation <- couverture, PR <- P90, onduleur taille <->
        nombre) rougit."""
        res = resultat()
        page = self.synthese(res)
        total = ('%.1f' % res['cascade']['total_pct']).replace('.', ',')
        for ligne in (
            '<tr><th>Onduleurs</th><td>ONDULEUR-ESSAI-1 \u00d7 1 (10,0 kW)</td></tr>',
            '<tr><th>Modules posés</th><td>12</td></tr>',
            '<tr><th>Ratio de performance (PR)</th><td>0,799</td></tr>',
            f'<tr><th>Pertes totales</th><td>{total} %</td></tr>',
            '<tr><th>Autoconsommation</th><td>62,0 %</td></tr>',
            '<tr><th>Couverture des besoins</th><td>71,0 %</td></tr>',
        ):
            with self.subTest(ligne=ligne):
                self.assertIn(ligne, page)

    def test_acal756_ordre_des_lignes_motif_d_une_cle_absente_et_borne_haute(self):
        """ACAL756 — l'exemple du contrat : au plus 12 lignes, dans l'ordre de
        lecture écrit ICI ; une clé absente dit « non calculée » et son motif
        servi, jamais 0 ; la mention « borne haute » n'accompagne le P50 que si
        ``production.total.complete`` est faux. Mutants : permuter deux lignes,
        imprimer 0 pour un taux absent, ou imprimer la mention d'un résultat
        complet ⇒ rouge."""
        from apps.calepinage.services.rapport import energie_kwh_fr
        ordre = ['Puissance crête', 'Modules posés', 'Onduleurs',
                 'Production annuelle P50', 'Production annuelle P90',
                 'Productible spécifique', 'Ratio de performance (PR)',
                 'Pertes totales', 'Contrôles électriques non conformes',
                 'Écart avec PVGIS', 'Couverture des besoins',
                 'Autoconsommation']
        res = resultat()
        page = self.synthese(res)
        self.assertEqual(re.findall(r'<tr><th>([^<]*)</th>', page), ordre)
        self.assertEqual(page.count('<tr>'), 12)
        # Une clé absente : « non calculée » + le motif SERVI, jamais un zéro.
        motif = 'aucune consommation saisie'
        res['autoconsommation'] = {'taux_couverture': None,
                                   'taux_autoconsommation': None,
                                   'motif_absence': motif}
        absente = self.synthese(res)
        for titre in ('Couverture des besoins', 'Autoconsommation'):
            self.assertIn('<tr><th>%s</th><td>non calculée — %s</td></tr>'
                          % (titre, motif), absente)
        self.assertEqual(re.findall(r'<tr><th>([^<]*)</th>', absente), ordre)
        self.assertNotRegex(absente, r'<td>0(,0)? ?%?</td>')
        # La mention servie n'est imprimée que sur un résultat INCOMPLET.
        mention = 'borne haute — 2 pertes non renseignées'
        total = res['production']['total']
        total['mention'] = mention
        self.assertIs(total['complete'], True)
        self.assertNotIn('borne haute', self.synthese(res))
        total['complete'] = False
        self.assertIn(
            '<tr><th>Production annuelle P50</th><td>%s kWh'
            '<span class="detail">%s</span></td></tr>'
            % (energie_kwh_fr(total['p50_kwh']), mention),
            self.synthese(res))

    def test_lot66_pertes_totales_partielles_le_disent_au_meme_endroit(self):
        """Lot 66 — « Pertes totales 7,0 % » à côté de « 7 pertes non renseignées » : sur un résultat incomplet, la
        ligne des pertes porte la mention SERVIE « partiel — … » ; sur un résultat complet, rien. Mutant : ne pas lire
        ``mention_pertes`` ⇒ rouge."""
        res = resultat()
        total = res['production']['total']
        mention = 'partiel — 7 pertes non renseignées, non comptées dans ce total'
        total['mention_pertes'] = mention
        self.assertNotIn('partiel', self.synthese(res))
        total['complete'] = False
        pertes = ('%.1f' % res['cascade']['total_pct']).replace('.', ',')
        ligne = '<tr><th>Pertes totales</th><td>%s %%<span class="detail">%s</span></td></tr>' % (pertes, mention)
        self.assertIn(ligne, self.synthese(res))

    def test_acal1912_panneaux_non_raccordes_dits_dans_la_synthese(self):
        """ACAL1912 — 4 panneaux sans onduleur (``hors_chaine.modules`` servi) :
        la synthèse dit, une fois, la phrase SERVIE sous « Modules posés » (pas
        seulement la page des avertissements du moteur) ; aucun panneau hors
        chaîne ⇒ rien. Mutant : ne pas lire ``hors_chaine`` ⇒ rouge."""
        from html import escape

        from apps.calepinage.services.agregation_electrique import (
            phrase_non_raccordes)
        res = copy.deepcopy(resultat())
        res['production']['hors_chaine'] = {'modules': 4, 'p50_kwh': 1200}
        page = self.synthese(res)
        attendu = escape(phrase_non_raccordes(4))
        self.assertEqual(page.count(attendu), 1, page)
        self.assertRegex(page, r'<th>Modules posés</th><td>[^<]*<span class="detail">'
                         + re.escape(attendu))
        self.assertLessEqual(page.count('<tr>'), 12)
        res['production']['hors_chaine'] = {'modules': 0, 'p50_kwh': None}
        self.assertNotIn('raccordé', self.synthese(res))

    def test_acal1912_kwc_compte_a_cote_du_kwc_pose(self):
        """ACAL1912 (reprise) — panneaux hors chaîne et kWc COMPTÉ
        (``production.total.kwc``) différent du kWc posé : « Puissance crête »
        porte la phrase de l'écran (``PanneauxNonRaccordes``) ; kWc égaux, ou
        aucun panneau hors chaîne ⇒ le kWc posé seul. Mutant : ne pas lire
        ``production.total.kwc`` ⇒ rouge."""
        from apps.calepinage.services.rapport import synthese
        res = copy.deepcopy(resultat())
        res['pose']['kwc'], res['pose']['total_modules'] = 8.52, 12
        res['production']['total']['kwc'] = 6.39
        res['production']['hors_chaine'] = {'modules': 3, 'p50_kwh': 900}
        page = self.synthese(res)
        attendu = ('Production comptée sur 9 des 12 panneaux posés '
                   '(6,39 kWc sur 8,52 kWc).')
        self.assertRegex(page, r'<th>Puissance crête</th><td>8,52 kWc<span class="detail">'
                         + re.escape(attendu) + '</span></td>')
        self.assertEqual(page.count('Production comptée'), 1, page)
        anglais = synthese.html_de_section({'resultat': res, 'langue': 'en'})
        self.assertIn('(6.39 kWc of 8.52 kWc)', anglais)
        self.assertNotIn('Production comptée', anglais)
        self.assertLessEqual(page.count('<tr>'), 12)
        res['production']['total']['kwc'] = 8.52
        self.assertNotIn('Production comptée', self.synthese(res))
        res['production']['total']['kwc'] = 6.39
        res['production']['hors_chaine'] = {'modules': 0, 'p50_kwh': None}
        self.assertNotIn('Production comptée', self.synthese(res))

    def test_la_synthese_en_anglais_traduit_et_utilise_le_point_decimal(self):
        from apps.calepinage.services.rapport import synthese
        res = resultat()
        res['pose']['kwc'] = 10.725
        page = synthese.html_de_section({'resultat': res, 'langue': 'en'})
        self.assertIn('Peak power', page)
        self.assertIn('10.73 kWc', page)  # D5 : deux décimales au plus (valeur servie : 10.725)
        self.assertNotIn('10,73', page)
        self.assertNotIn('Puissance crête', page)
        self.assertIn('no non-compliant check', page)
        vide = synthese.html_de_section(
            {'resultat': resultat('exemple_vide'), 'langue': 'en'})
        self.assertIn('not calculated', vide)
        self.assertNotIn('non calculée', vide)

    def test_non_calcule_s_accorde_avec_le_libelle_de_la_ligne(self):
        # Le débit, l'écart et le productible sont masculins ; les
        # pertes sont plurielles : « non calculée » partout était faux.
        from apps.calepinage.services.rapport import synthese
        pompage = synthese._lignes_pompage(
            {'langue': 'fr', 'resultat_stocke': {}, 'sans_simulation': True},
            {}, None)
        page = ''.join(pompage)
        self.assertIn('Débit au point de fonctionnement</th><td>non calculé',
                      page)
        self.assertIn('Hauteur manométrique totale (HMT)</th><td>non calculée',
                      page)
        self.assertIn('Volume pompé par jour</th><td>non calculé —', page)
        self.assertIn('Puissance crête</th><td>non calculée', page)
        self.assertNotIn('Débit au point de fonctionnement</th><td>non calculée',
                         page)
        res = resultat('exemple_vide')
        page = self.synthese(res)
        for libelle_, attendu in (
                ('Productible spécifique', 'non calculé'),
                ('Pertes totales', 'non calculées'),
                ('Production annuelle P50', 'non calculée'),
                ('Couverture des besoins', 'non calculée')):
            with self.subTest(libelle=libelle_):
                self.assertRegex(
                    page, r'<th>%s</th><td>[^<]*%s\b'
                    % (re.escape(libelle_), attendu))

    def test_acal756_l_ecart_absent_dit_le_motif_servi(self):
        res = resultat()
        res['validation'] = {'ecart_pct': None, 'motif': 'Série déposée.',
                             'avertissement': None}
        self.assertIn('Écart avec PVGIS</th><td>non calculé — Série déposée.',
                      self.synthese(res))

    def test_r58_un_quantile_absent_dit_au_client_pourquoi_sans_consigne_d_installateur(self):
        # R58 obs. 6 — le motif servi d'un P90 absent (``incertitude._motif_de_refus``)
        # est une consigne d'INSTALLATEUR : le rapport client dit la cause en mots
        # à lui, lue dans les grandeurs servies, et n'imprime jamais la consigne.
        consigne = ("σ n'a pas pu être établi, et aucune incertitude n'a été saisie "
                    "pour cette société. Renseignez « σ météo » dans les réglages "
                    "de simulation, avec sa source.")
        res = resultat()
        total = res['production']['total']
        total['complete'] = True
        total['annual_variability'] = None
        for cle in ('p75_kwh', 'p90_kwh', 'p95_kwh'):
            total[cle] = None
            total['%s_motif' % cle] = consigne
        page = self.synthese(res)
        self.assertIn("non calculée — l&#x27;incertitude de cette étude n&#x27;est pas "
                      "renseignée", page)
        self.assertNotIn('Renseignez', page)
        self.assertNotIn('cette société', page)
        self.assertNotIn('réglages de simulation', page)
        from apps.calepinage.services.rapport import synthese
        self.assertIn('the uncertainty of this study is not documented',
                      synthese.html_de_section({'resultat': res, 'langue': 'en'}))
        # Un P50 nul n'est pas un P50 absent : le client lit la vraie cause.
        total['p50_kwh'] = 0
        self.assertIn('la production P50 de cette étude est nulle', self.synthese(res))
        total['p50_kwh'] = None
        self.assertIn("la production P50 de cette étude n&#x27;est pas calculée",
                      self.synthese(res))

    def test_la_production_et_les_restes_de_la_synthese_suivent_la_langue(self):
        from apps.calepinage.services.rapport import production, synthese
        res = resultat()
        fr = production.html_de_section({'resultat': res})
        en = production.html_de_section({'resultat': res, 'langue': 'en'})
        self.assertIn('Production annuelle P50 (kWh)', fr)
        self.assertIn('Annual yield P50 (kWh)', en)
        self.assertNotIn('Production annuelle', en)
        self.assertIn('ANNUAL quantiles', en)
        total = {'complete': False, 'mention': 'borne haute — 1 perte',
                 'p75_kwh_motif': 'x'}
        self.assertEqual(production.texte_non_publie(total, 'p90_kwh'),
                         'non publié — résultat incomplet')
        self.assertEqual(production.texte_non_publie(total, 'p90_kwh', 'en'),
                         'not published — incomplete result')
        verdict = {'validation': {'ecart_pct': 3.25,
                                  'verdict': 'dans_la_tolerance'}}
        self.assertIn('dans la tolerance', synthese._ecart(verdict))
        self.assertIn('within tolerance', synthese._ecart(verdict, 'en'))

    def test_la_synthese_suit_la_garde_dans_le_rapport(self):
        page = html_du_rapport(NU, resultat=resultat(), site=SITE,
                               identite=IDENTITE, styles=STYLES)
        self.assertIn('Synthèse', page)
        self.assertLess(page.index('Synthèse'),
                        page.index('Site et source météo'))

    def test_une_donnee_absente_est_non_calculee_jamais_zero(self):
        res = resultat('exemple_vide')
        page = self.synthese(res)
        self.assertIn('non calculée', page)
        self.assertNotIn('>0 kWh<', page)
        self.assertNotIn('>0,0 %<', page)

    def test_un_resultat_incomplet_porte_la_mention_borne_haute(self):
        res = resultat()
        res['production']['total']['complete'] = False
        res['production']['total']['mention'] = 'borne haute — 2 pertes'
        self.assertIn('borne haute — 2 pertes', self.synthese(res))

    def test_onduleur_choisi_sans_chaine_ne_dit_pas_aucun_onduleur(self):
        """T4-U2-014 — calepinage 1933 : Huawei 50 kW choisi à l'étape Électrique
        (la même ``resoudre_materiel`` que le rapport), mais le module n'est pas
        désigné : aucune chaîne, donc ``electrique.onduleurs`` vide. Le rapport
        imprimait « aucun onduleur désigné » ; il dit la VRAIE cause servie."""
        res = resultat()
        res['electrique'] = {'chainage': None, 'onduleurs': [],
                             'affectation': [], 'verdicts': []}
        absent = "module PV non désigné — désignez-le dans l'onglet Matériel électrique"
        res['avertissements'] = ['La production n’est pas encore calculée.', absent]
        page = self.synthese(res)
        attendu = ('non calculés — aucune chaîne calculée : module PV non désigné '
                   '— désignez-le dans l&#x27;onglet Matériel électrique')
        self.assertIn('<tr><th>Onduleurs</th><td>%s</td></tr>' % attendu, page)
        self.assertIn('<tr><th>Contrôles électriques non conformes</th><td>%s'
                      '</td></tr>' % attendu, page)
        self.assertNotIn('aucun onduleur désigné', page)
        # Fiche de l'onduleur incomplète : la cause est la fiche, pas l'absence.
        res['avertissements'] = ['onduleur : bas de plage MPPT']
        self.assertIn('aucune chaîne calculée : onduleur : bas de plage MPPT',
                      self.synthese(res))
        # Rien de servi qui l'explique : la chaîne absente est dite, sans inventer.
        res['avertissements'] = []
        self.assertIn('non calculés — aucune chaîne calculée</td>', self.synthese(res))

    def test_synthese_sans_onduleur_dit_son_motif(self):
        # ACAL1677 - cas 1898 : aucun onduleur désigné, aucun verdict. Les
        # deux lignes disaient « non calculée » SANS motif.
        res = resultat()
        res['electrique'] = {'chainage': None, 'onduleurs': [],
                             'affectation': [], 'verdicts': []}
        # T4-U2-014 — « aucun onduleur désigné » vient de l'absence SERVIE.
        res['avertissements'] = [
            "onduleur non désigné — désignez-le dans l'onglet Matériel électrique"]
        page = self.synthese(res)
        self.assertIn(
            '<tr><th>Onduleurs</th><td>non calculés — aucun onduleur '
            'désigné</td></tr>', page)
        self.assertIn(
            '<tr><th>Contrôles électriques non conformes</th><td>non '
            'calculés — aucun onduleur désigné</td></tr>', page)
        self.assertNotIn('<td>non calculée</td>', page)

    def test_synthese_controles_lisent_le_motif_servi(self):
        # ACAL1677 - un onduleur désigné mais aucun verdict : le motif
        # électrique SERVI sur l'onduleur (``onduleurs[].motif``) est imprimé
        # tel quel ; sans motif servi, la chaîne absente est nommée.
        res = resultat()
        res['electrique']['verdicts'] = []
        res['electrique']['onduleurs'][0]['motif'] = 'tension MPPT hors plage'
        page = self.synthese(res)
        self.assertIn('non calculés — tension MPPT hors plage', page)
        self.assertIn('ONDULEUR-ESSAI-1', page)
        res['electrique']['onduleurs'][0]['motif'] = ''
        self.assertIn('non calculés — aucune chaîne calculée',
                      self.synthese(res))

    def _cas_1945(self, complet=False):
        # ACAL1701 - calepinage 1945 : 5 × 710 Wc = 3,55 kWc ; P50 servi
        # 8 198,3 kWh ; productible = 8 198,3 / 3,55 = 2 309,4 kWh/kWc (fait
        # à la main : 3,55 × 2 309,4 = 8 198,37) ; 19 pertes non renseignées.
        res = resultat()
        res['pose']['kwc'] = 3.55
        total = res['production']['total']
        total.update(kwc=3.55, p50_kwh=8198.3, specific_yield_kwh_kwc=2309.4,
                     complete=complet,
                     mention='' if complet
                     else 'borne haute — 19 pertes non renseignées')
        return res

    def test_synthese_incomplete_le_productible_porte_la_mention(self):
        page = self.synthese(self._cas_1945())
        self.assertIn(
            '<tr><th>Productible spécifique</th><td>2 309,4 kWh/kWc'
            '<span class="detail">borne haute — 19 pertes non renseignées'
            '</span></td></tr>', page)
        self.assertIn('8 198 kWh<span class="detail">borne haute — '
                      '19 pertes non renseignées</span>', page)
        # Un résultat complet imprime les deux lignes comme avant.
        complet = self.synthese(self._cas_1945(complet=True))
        self.assertIn('<tr><th>Productible spécifique</th><td>2 309,4 '
                      'kWh/kWc</td></tr>', complet)
        self.assertNotIn('borne haute', complet)

    def test_section_production_incomplete_le_productible_porte_la_mention(
            self):
        from apps.calepinage.services.rapport import production

        page = production.html_de_section({'resultat': self._cas_1945()})
        self.assertIn(
            '<tr><th>Productible spécifique (kWh/kWc)</th><td>2 309,4 '
            '<span class="detail mention-borne-haute">borne haute — 19 pertes '
            'non renseignées</span></td></tr>', page)

    def test_la_mention_borne_haute_s_imprime_en_corps_lisible(self):
        # Le rendu COMPLET du rapport porte les feuilles de style des
        # sections : la mention (classe ``detail``) de la synthèse et de la
        # production est en 9 pt au moins (elle l'était en 7,5 pt gris).
        page = html_du_rapport(NU, resultat=self._cas_1945(), site=SITE,
                               identite=IDENTITE, styles=STYLES)
        tailles = re.findall(
            r'\.(?:synthese|production-totaux|production-quantiles) '
            r'\.detail[^{]*\{[^}]*font-size:([\d.]+)pt', page)
        self.assertTrue(tailles)
        for taille in tailles:
            self.assertGreaterEqual(float(taille), 9.0)

    def test_un_controle_non_conforme_est_nomme(self):
        res = resultat()
        res['electrique']['verdicts'][0]['conforme'] = False
        res['electrique']['verdicts'][0]['libelle'] = 'Voc trop haute'
        self.assertIn('Voc trop haute', self.synthese(res))


class MiseEnPageTest(unittest.TestCase):
    def setUp(self):
        self.html = html_de_rapport(rapport())

    def test_une_garde_puis_une_section_par_code(self):
        self.assertEqual(self.html.count('class="page-de-garde"'), 1)
        imprimees = re.findall(r'data-section="([a-z_]+)"', self.html)
        self.assertEqual(imprimees, [s['code'] for s in rapport()['sections']
                                     if s['code'] != 'garde'])

    def test_aucune_section_n_est_imprimee_vide(self):
        html = html_de_rapport(rapport(resultat=resultat('exemple_vide')))
        for bloc in re.findall(r'<section class="section-rapport".*?'
                               r'</section>', html):
            corps = re.sub(r'<h2>.*?</h2>', '', bloc)
            self.assertTrue(re.sub(r'<[^>]+>', '', corps).strip(), bloc)
        self.assertIn('Donnée manquante', html)
        self.assertIn('production mois par mois', html)  # ACAL1716 — plus la clé brute
        self.assertNotIn('production.mensuel[]', html)

    def test_le_pied_porte_le_devis_lie_sinon_le_projet_et_la_date(self):
        pied = re.search(r'<div class="gabarit-pied">.*?</div></div>',
                         self.html).group(0)
        self.assertIn('<div>Villa Anfa · 23/09/2026</div>', pied)
        for interne in ('entrée', 'moteur', 'simulation', '#'):
            self.assertNotIn(interne, pied)
        with mock.patch('apps.calepinage.services.equipements.'
                        'reference_du_devis_lie', return_value='DEV-2026-0042'):
            lie = html_de_rapport(rapport())
        self.assertIn('<div>DEV-2026-0042 · 23/09/2026</div>', lie)
        self.assertNotIn('Villa Anfa · 23/09/2026', lie)
        self.assertIn('@bottom-left{content:element(gabarit-pied)', self.html)

    def test_la_garde_d_un_projet_sans_titre_n_imprime_aucun_numero(self):
        sans_titre = SimpleNamespace(**dict(vars(NU), titre='', pk=7))
        lue = dict(IDENTITE, projet='Calepinage #7')
        devis = ('apps.calepinage.services.equipements.'
                 'reference_du_devis_lie')
        for reference, client, langue, attendu in (
                ('DEV-2026-0042', 'Mme Bennani', 'fr', 'DEV-2026-0042'),
                ('', 'Mme Bennani', 'fr', 'Mme Bennani'),
                ('', '', 'fr', 'Étude photovoltaïque'),
                ('', '', 'en', 'Photovoltaic study')):
            with self.subTest(attendu=attendu), mock.patch(
                    'apps.calepinage.services.documents.gabarit_document.'
                    'identite_du_calepinage',
                    return_value=dict(lue, client=client)), mock.patch(
                    devis, return_value=reference):
                construit = construire_rapport(
                    sans_titre, langue=langue, resultat=resultat(),
                    resultat_stocke=POMPAGE_STOCKE, site=SITE, styles=STYLES)
                self.assertEqual(construit['identite']['projet'], attendu)
                self.assertNotIn('Calepinage #', html_de_rapport(construit))

    def test_aucun_mot_de_montant_aucun_acces_reseau(self):
        texte = re.sub(r'<style>.*?</style>', '', self.html, flags=re.S)
        texte = re.sub(r'<[^>]+>', ' ', texte)
        self.assertIsNone(MOTS_DE_MONTANT.search(texte),
                          MOTS_DE_MONTANT.search(texte))
        for interdit in ('http://', 'https://', '@import', '<img'):
            self.assertNotIn(interdit, self.html)

    def test_les_nombres_sont_imprimes_tels_que_servis(self):
        # production.total.p50_kwh = 13000.0 : ni arrondi ; les milliers se groupent (R3-18).
        self.assertIn('13\u202f000', self.html)  # D5 : kWh en entier

    def test_la_langue_anglaise_titre_les_sections_en_anglais(self):
        html = html_de_rapport(rapport(langue='en'))
        self.assertIn('<html lang="en"', html)
        self.assertIn('<h2>Loss chain</h2>', html)
        self.assertIn('Design report', html)

    def test_l_arabe_retombe_sur_le_francais_en_le_disant(self):
        html = html_de_rapport(rapport(langue='ar'))
        self.assertIn('<html lang="fr"', html)
        self.assertIn('Document demandé en arabe', html)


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


class RenduPartageTest(unittest.TestCase):
    OPTIONS = dict(resultat=None, site=SITE, identite=IDENTITE, styles=STYLES)

    def test_le_pdf_passe_par_la_plomberie_partagee_et_la_meme_mise_en_page(
            self):
        options = dict(self.OPTIONS, resultat=resultat())
        with mock.patch('core.pdf.render_pdf',
                        return_value=b'%PDF-simule') as rendu:
            octets = rendre_rapport(NU, **options)
            servi = rendu.call_args.kwargs['html']
            # Le sommaire compte les pages de chaque section par
            # ``core.pdf.render_pdf`` : l'attendu est composé sous le MÊME
            # rendu simulé (au vrai rendu, la section production d'ACAL694/708
            # tient sur deux pages et décale le sommaire d'une page).
            attendu = html_du_rapport(NU, **options)
        self.assertEqual(octets, b'%PDF-simule')
        self.assertEqual(servi, attendu)

    def test_la_publication_n_est_calculee_qu_une_fois_par_rapport(self):
        from apps.calepinage.services import electrique

        def lire(calepinage, *_args, **_options):
            electrique.resultat_calepinage(calepinage)

        base = 'apps.calepinage.services.rapport.'
        with mock.patch.object(electrique, '_resultat_calepinage_calcule',
                               return_value={}) as calcul, \
                mock.patch(base + '_schema_du_calepinage', side_effect=lire), \
                mock.patch(base + '_motif_schema', return_value=''), \
                mock.patch(base + '_html_et_pages_du_rapport',
                           side_effect=lambda c, **o: (lire(c) or '', None)), \
                mock.patch(base + '_suite_du_rapport', return_value=b''), \
                mock.patch(base + '_corps_au_total', return_value=b'%PDF-'):
            rendre_rapport(NU)
        self.assertEqual(calcul.call_count, 1)

    def test_l_apercu_et_le_pdf_partagent_une_seule_fonction(self):
        self.assertIs(mise_en_page('rapport_etude'), html_du_rapport)

    def test_aucun_import_weasyprint_direct(self):
        self.assertNotIn('import weasyprint', SOURCE)
        self.assertNotIn('from weasyprint', SOURCE)
        self.assertNotRegex(SOURCE, r'TAQINOR|taqinor\.ma')


@tag('pdf')
class RenduReelTest(unittest.TestCase):
    """WeasyPrint + PyMuPDF réels — étiqueté ``pdf`` (hors du palier CI)."""

    def setUp(self):
        try:
            importlib.import_module('fitz')
            importlib.import_module('weasyprint')
        except Exception:  # bibliothèques natives absentes
            self.skipTest('WeasyPrint ou PyMuPDF indisponible sur ce poste')

    def test_un_calepinage_simule_rend_un_pdf_non_vide_sans_montant(self):
        import fitz

        from apps.calepinage.services.pack_technique import compter_pages

        octets = rendre_rapport(NU, resultat=resultat(), site=SITE,
                                identite=IDENTITE, styles=STYLES)
        self.assertGreater(compter_pages(octets), 1)
        document = fitz.open(stream=octets, filetype='pdf')
        try:
            texte = '\n'.join(page.get_text() for page in document)
        finally:
            document.close()
        self.assertIsNone(MOTS_DE_MONTANT.search(texte),
                          MOTS_DE_MONTANT.search(texte))
        self.assertIn('abababababab', texte)


PDF = b'%PDF-1.7 rapport simule'


class EndpointRapportEnBaseTest(BaseApiCalepinage):
    """``GET …/rapport-etude.pdf/`` — câblage, société, permission (CI).

    Le rendu WeasyPrint est simulé (``core.pdf.render_pdf`` a ses propres
    essais) et le résultat servi est celui du CONTRAT (``resultat_calepinage``
    a les siens) : ce qui est vérifié ici, c'est la porte.
    """

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk,
            titre='Villa Anfa', roof_layout=LAYOUT,
            layout_hash='a' * 64, resultat=resultat())
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=7, titre='Chez la voisine',
            roof_layout=LAYOUT, resultat=resultat())
        self.sans_resultat = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk,
            titre='Jamais calculé', roof_layout=LAYOUT)

    def _url(self, calepinage, suite=''):
        return f'{url_detail(calepinage.pk)}rapport-etude.pdf/{suite}'

    def _get(self, calepinage, api=None, suite=''):
        with mock.patch(
                'apps.calepinage.services.electrique.resultat_calepinage',
                return_value=resultat()), \
                mock.patch('core.pdf.render_pdf', return_value=PDF) as rendu:
            reponse = get_apres_preparation(
                api or self.api, self._url(calepinage, suite))
        return reponse, rendu

    def test_le_pdf_se_telecharge_borne_societe(self):
        reponse, rendu = self._get(self.calepinage)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse['Content-Type'], 'application/pdf')
        self.assertEqual(reponse.content, PDF)
        # Lot 69 — ``nom_de_livrable`` : ``rapport-etude-<titre du calepinage>.pdf`` (fixture « Villa Anfa »).
        self.assertEqual(reponse['Content-Disposition'], 'attachment; filename="rapport-etude-villa-anfa.pdf"')
        self.assertEqual(rendu.call_args.kwargs['company'], self.company)
        self.assertIn('data-section="pertes"', rendu.call_args.kwargs['html'])

    def test_acal834_post_pompage_puis_pdf_imprime_la_section(self):
        """ACAL834 : POST ``pompage/`` (vue réelle) puis ``rapport-etude.pdf/`` :
        le HTML remis au rendu porte la section lue sur le stocké."""
        reponse = self.api.post(
            f'{url_detail(self.calepinage.pk)}pompage/',
            {'hmt_saisie': 61.5, 'debit_souhaite_m3h': 4.0}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:400])
        self.assertTrue(reponse.json()['enregistre'], reponse.json())
        _reponse, rendu = self._get(self.calepinage)
        page = rendu.call_args.kwargs['html']
        self.assertIn('data-section="pompage"', page)
        self.assertIn('HMT saisie (m)</th><td class="valeur">61,5', page)

    def test_acal1928_la_route_resultat_sert_les_pertes_manquantes_en_mots(self):
        """ACAL1928 : ``GET resultat/`` (la lecture des onglets Pertes et
        Production) nomme en mots les postes manquants et le réglage à saisir ;
        aucun code de poste ni chemin pointé ne sort de la route."""
        incomplet = resultat()
        incomplet['production']['total'].update({
            'complete': False, 'socle_manquant': ['salissure', 'lid', 'ohmique_dc'],
            'performance_ratio_motif': ('Réglages à saisir : electrique_societe.'
                                        'seuil_bas_dc_ac')})
        with mock.patch('apps.calepinage.views.electrique.resultat_calepinage',
                        return_value=incomplet):
            reponse = self.api.get(f'{url_detail(self.calepinage.pk)}resultat/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        total = reponse.data['production']['total']
        self.assertEqual(total['socle_manquant'], [
            'Salissure', 'LID (première exposition)', 'Pertes ohmiques DC'])
        self.assertNotIn('electrique_societe.', total['performance_ratio_motif'])
        self.assertNotIn('seuil_bas_dc_ac', total['performance_ratio_motif'])

    def test_la_langue_demandee_est_servie(self):
        _reponse, rendu = self._get(self.calepinage, suite='?langue=en')
        self.assertIn('<html lang="en"', rendu.call_args.kwargs['html'])

    def test_sans_resultat_400_en_nommant_resultat(self):
        reponse, rendu = self._get(self.sans_resultat)
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('resultat', reponse.data)
        rendu.assert_not_called()

    def test_une_cle_de_cout_stockee_est_refusee_400(self):
        donnees = resultat()
        donnees['pose']['prix_achat_total'] = 1
        self.calepinage.resultat = donnees
        self.calepinage.save(update_fields=['resultat'])
        reponse, _rendu = self._get(self.calepinage)
        self.assertEqual(reponse.status_code, 409)
        self.assertTrue(any('prix_achat' in cle for cle in reponse.data))

    def test_une_autre_societe_est_introuvable(self):
        reponse, _rendu = self._get(self.etranger)
        self.assertEqual(reponse.status_code, 404)

    def test_sans_permission_de_lecture_c_est_403(self):
        reponse, _rendu = self._get(self.calepinage, api=self.api_sans)
        self.assertEqual(reponse.status_code, 403)


class PreparationDuRapportEnBaseTest(BaseApiCalepinage):
    """ACAL2174 — la route sert un ÉTAT : en cours (202), prêt (200 PDF) ou
    échec (409 nommé). La tâche n'est lancée qu'une fois par préparation."""

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk,
            titre='Villa Anfa', roof_layout=LAYOUT,
            layout_hash='a' * 64, resultat=resultat())
        self.url = f'{url_detail(self.calepinage.pk)}rapport-etude.pdf/'
        self.envois = []
        for patch in (
                mock.patch('celery.app.task.Task.delay', autospec=True,
                           side_effect=lambda tache, **kw:
                           self.envois.append((tache, kw))),
                mock.patch(
                    'apps.calepinage.services.electrique.resultat_calepinage',
                    return_value=resultat())):
            patch.start()
            self.addCleanup(patch.stop)

    def _travailler(self, **rendu):
        """Le travailleur exécute la dernière préparation envoyée."""
        tache, kwargs = self.envois[-1]
        with mock.patch('core.pdf.render_pdf', **rendu) as moteur:
            tache.apply(kwargs=kwargs)
        return moteur

    def _en_cours(self):
        reponse = self.api.get(self.url)
        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        attendu = self._preparation()['en_cours']
        self.assertEqual(reponse.status_code, attendu['statut'])
        self.assertEqual(reponse.json(), attendu['corps'])

    def _preparation(self):
        chemin = (pathlib.Path(__file__).resolve().parent.parent
                  / 'contract_samples' / 'rapport_etude.json')
        return json.loads(chemin.read_text(encoding='utf-8'))['preparation']

    def test_en_cours_puis_pret(self):
        with mock.patch('core.pdf.render_pdf') as moteur:
            self._en_cours()
            self._en_cours()
        moteur.assert_not_called()  # la requête ne met rien en page
        self.assertEqual(len(self.envois), 1)
        self.assertEqual(self.envois[0][1]['company_id'], self.company.pk)
        self._travailler(return_value=PDF)
        pret = self.api.get(self.url)
        self.assertEqual(pret.status_code, 200)
        self.assertEqual(pret['Content-Type'], 'application/pdf')
        self.assertEqual(pret.content, PDF)
        self.assertEqual(pret['Content-Disposition'],
                         'attachment; filename="rapport-etude-villa-anfa.pdf"')
        # L'issue se lit une fois : le geste suivant prépare à neuf.
        self._en_cours()
        self.assertEqual(len(self.envois), 2)

    def test_en_cours_puis_echec_en_clair_puis_relance(self):
        self._en_cours()
        self._travailler(side_effect=RuntimeError('cairo: boom'))
        echec = self.api.get(self.url)
        self.assertEqual(echec.status_code, 409)
        self.assertEqual(list(echec.json()), ['resultat'])
        self.assertEqual(echec.json(), self._preparation()['echec']['corps'])
        self.assertNotIn('cairo', echec.content.decode('utf-8'))
        self._en_cours()
        self.assertEqual(len(self.envois), 2)

    def test_une_preparation_sans_issue_finit_en_echec(self):
        from apps.calepinage.services.documents import preparation_rapport

        self._en_cours()
        with mock.patch.object(preparation_rapport, 'PERIME_S', -1):
            echec = self.api.get(self.url)
        self.assertEqual(echec.status_code, 409)
        self.assertIn('resultat', echec.json())

    def test_une_donnee_changee_ouvre_une_preparation_neuve(self):
        self._en_cours()
        self._travailler(return_value=PDF)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            titre='Villa Gauthier')
        self._en_cours()
        self.assertEqual(len(self.envois), 2)

    def test_l_etat_n_est_jamais_servi_a_une_autre_societe(self):
        self._en_cours()
        self._travailler(return_value=PDF)
        intrus = Calepinage.objects.create(
            company=self.autre, lead_id=7, titre='Voisine',
            roof_layout=LAYOUT, resultat=resultat())
        reponse = self.api.get(
            f'{url_detail(intrus.pk)}rapport-etude.pdf/?etat=pret')
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(len(self.envois), 1)


if __name__ == '__main__':  # pragma: no cover
    unittest.main()


class AnnexeEtValidationSansCleBruteTest(unittest.TestCase):
    """ACAL1716 — « Donnée manquante » et la méthode de validation parlent
    métier : aucun chemin pointé (``production.total.p50_kwh``) ni code de
    poste (``thermique, ohmique_ac``) dans le texte imprimé."""

    def test_table_non_calcule_sans_chemin_pointe(self):
        from apps.calepinage.services.rapport.annexe_hypotheses import _table_non_calcule

        html = _table_non_calcule([
            ('production.total.p50_kwh', 'Donnée manquante'),
            ('production.base', 'Donnée manquante'),
            ('production.mensuel[]', 'Donnée manquante')])
        for brut in ('production.total', 'production.base', 'production.mensuel', 'p50_kwh'):
            self.assertNotIn(brut, html)

    def test_methode_de_validation_sans_code_de_poste(self):
        from apps.calepinage.services.rapport.validation import html_de_section

        html = html_de_section({'resultat': {}})
        for code in ('thermique', 'ohmique_ac'):
            self.assertNotIn(code, html)


class PompageSansSimulationTest(unittest.TestCase):
    """D-ACAL-178 (04/12/2026) - le rapport d'un POMPAGE se rend sans
    simulation : plan de pose et panneaux dits, production, economies, pertes
    et pages electriques OMISES (jamais un zero a la place)."""

    SERVI = {'simule': False, 'pose': {'kwc': 5.4, 'total_modules': 10,
                                       'pans': [{'nom': 'Pan 1'}]}}

    def _rapport(self):
        return rapport(resultat=copy.deepcopy(self.SERVI), pompage=True)

    def test_les_pages_de_production_et_d_electricite_sont_omises(self):
        codes = [s['code'] for s in self._rapport()['sections']]
        for omis in ('production', 'autoconsommation', 'validation',
                     'site_meteo', 'pertes', 'ombrage', 'electrique',
                     'nomenclature', 'preuve'):
            self.assertNotIn(omis, codes)
        for gardee in ('garde', 'synthese', 'systeme'):
            self.assertIn(gardee, codes)

    def test_la_synthese_est_disponible_sans_ligne_de_production(self):
        rapport_ = self._rapport()
        sections = {s['code']: s for s in rapport_['sections']}
        self.assertTrue(sections['synthese']['disponible'],
                        sections['synthese']['manque'])
        html = html_de_rapport(rapport_)
        self.assertNotIn('Pertes totales', html)
        self.assertNotIn('Production annuelle', html)

    def test_un_autre_calepinage_garde_ses_pages_de_production(self):
        codes = [s['code'] for s in rapport(pompage=False)['sections']]
        for gardee in ('production', 'pertes', 'electrique'):
            self.assertIn(gardee, codes)
