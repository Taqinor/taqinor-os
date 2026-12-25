"""CALX257 — le calepinage PUBLIE les kWh que le barème société calcule.

Ce qui est prouvé ici :

* avec le réglage de la société, chaque mois porte ``kwh`` (la facture réelle
  SRM n° 643769639 : 496,03 MAD d'énergie + 39,94 MAD de charges fixes ⇒
  359 kWh) et l'avertissement « conversion non faite » disparaît ;
* SANS société : aucun réglage n'est lu (le lecteur n'est jamais appelé),
  ``kwh`` reste ``None`` et le motif NOMME le réglage manquant ;
* la classe est SAISIE : inconnue ⇒ ``ProfilInvalide.champ == 'classe'`` ;
* GARDE DE SOURCE — ``services/consommation.py`` ne porte aucune arithmétique
  de montant : il ne nomme aucun interne du barème, la fonction qui publie
  les kWh ne calcule rien, aucune opération n'y mélange un montant et une
  énergie, et la conversion vient de ``apps.parametres.tariff``.
  (``interpoler_factures``, CAL147, reste la seule forme en MAD du module :
  elle relie deux montants SAISIS — aucun barème, aucune énergie.)

Aucune base : ``TariffSettings`` NON enregistré (``SimpleTestCase``) — sauf
``SupposeServiParLaRouteTest`` (ACAL1648), qui lit ``GET resultat/`` sur un
calepinage et une fiche de module RÉELS.
"""
from __future__ import annotations

import ast
import pathlib
import re
import unittest
from decimal import Decimal

from django.test import SimpleTestCase

from apps.calepinage.services import consommation
from apps.calepinage.services.consommation import (
    AVIS_KWH_NON_CONVERTIS, ProfilInvalide, _profil_mensuel, _publier_kwh,
)
from apps.parametres.models_tariff import TariffSettings

from .test_api_liste import BaseApiCalepinage, url_detail


def lecteur(reglages, appels=None):
    def lire(company):
        if appels is not None:
            appels.append(company)
        return reglages
    return lire


class KwhPubliesTest(SimpleTestCase):

    def setUp(self):
        self.reglages = TariffSettings(
            redevance_compteur_mad_mois=Decimal('39.94'))

    def test_la_facture_reelle_publie_359_kwh_par_mois(self):
        profil = _profil_mensuel(facture_hiver=Decimal('535.97'))
        _publier_kwh(profil, 'SOCIETE', classe='residentiel',
                     lire_reglages=lecteur(self.reglages))
        for ligne in profil['mois']:
            self.assertAlmostEqual(ligne['kwh'], 359.0, delta=1.0)
            self.assertEqual(ligne['kwh_motif'], '')
        self.assertNotIn(AVIS_KWH_NON_CONVERTIS, profil['avertissements'])
        self.assertEqual(profil['conversion_kwh']['classe'], 'residentiel')
        self.assertEqual(profil['conversion_kwh']['motifs'], [])

    def test_un_mois_vide_reste_vide_avec_son_motif(self):
        profil = _profil_mensuel(facture_hiver=None, saisies={3: 535.97})
        _publier_kwh(profil, 'SOCIETE', classe='residentiel',
                     lire_reglages=lecteur(self.reglages))
        par_mois = {ligne['mois']: ligne for ligne in profil['mois']}
        self.assertAlmostEqual(par_mois[3]['kwh'], 359.0, delta=1.0)
        self.assertIsNone(par_mois[1]['kwh'])
        self.assertTrue(par_mois[1]['kwh_motif'])

    def test_sans_societe_kwh_none_et_le_motif_nomme_le_reglage(self):
        appels = []
        profil = _profil_mensuel(facture_hiver=Decimal('535.97'))
        _publier_kwh(profil, None, classe='residentiel',
                     lire_reglages=lecteur(self.reglages, appels))
        self.assertEqual(appels, [])          # jamais un réglage de repli
        for ligne in profil['mois']:
            self.assertIsNone(ligne['kwh'])
            self.assertIn('Tarification & ROI', ligne['kwh_motif'])
        motifs = profil['conversion_kwh']['motifs']
        self.assertEqual(len(motifs), 1)
        self.assertIn('Tarification & ROI', motifs[0])
        self.assertIn(motifs[0], profil['avertissements'])

    def test_classe_inconnue_refusee_en_la_nommant(self):
        profil = _profil_mensuel(facture_hiver=600)
        with self.assertRaises(ProfilInvalide) as capture:
            _publier_kwh(profil, 'SOCIETE', classe='commercial',
                         lire_reglages=lecteur(self.reglages))
        self.assertEqual(capture.exception.champ, 'classe')


#: Les internes du barème : le module qui PUBLIE ne doit en nommer aucun.
INTERNES_BAREME = frozenset({
    'Decimal', 'effective_kwh_price', 'effective_tiers',
    'force_motrice_prix_kwh_ttc', 'monthly_bill',
    'monthly_bill_force_motrice', 'monthly_bill_residentiel', 'prix_kwh_ttc',
    'redevance_compteur_mad_mois', 'residential_tiers',
    'selective_threshold_kwh', 'tolerance_kwh',
})

TERME_MONTANT = re.compile(r'mad|facture|montant|prix|tarif|ttc')
TERME_ENERGIE = re.compile(r'kwh')

ARITHMETIQUE = (ast.BinOp, ast.AugAssign)

INSTRUCTIONS_SIMPLES = (ast.Assign, ast.AugAssign, ast.AnnAssign, ast.Return,
                        ast.Expr)


def _arbre():
    source = pathlib.Path(consommation.__file__).read_text(encoding='utf-8')
    return ast.parse(source)


def _noms_de_code(noeud):
    """Les identifiants du CODE (jamais la prose des docstrings)."""
    for sous in ast.walk(noeud):
        if isinstance(sous, ast.Name):
            yield sous.id
        elif isinstance(sous, ast.Attribute):
            yield sous.attr
        elif isinstance(sous, ast.alias):
            yield sous.name
        elif isinstance(sous, ast.keyword) and sous.arg:
            yield sous.arg


def _termes(noeud):
    termes = set(_noms_de_code(noeud))
    for sous in ast.walk(noeud):
        if isinstance(sous, ast.Constant) and isinstance(sous.value, str):
            termes.add(sous.value)
    return {terme.lower() for terme in termes}


class GardeDeSourceTest(unittest.TestCase):

    def test_le_module_ne_nomme_aucun_interne_du_bareme(self):
        nommes = set(_noms_de_code(_arbre())) & INTERNES_BAREME
        self.assertEqual(nommes, set())

    def test_la_fonction_qui_publie_ne_calcule_rien(self):
        fonctions = {noeud.name: noeud for noeud in ast.walk(_arbre())
                     if isinstance(noeud, ast.FunctionDef)}
        for nom in ('_publier_kwh', '_lire_reglages_tarif'):
            calculs = [sous for sous in ast.walk(fonctions[nom])
                       if isinstance(sous, ARITHMETIQUE)
                       or (isinstance(sous, ast.UnaryOp)
                           and isinstance(sous.op, ast.USub))]
            self.assertEqual(calculs, [], nom)

    def test_aucune_operation_ne_melange_montant_et_energie(self):
        # À l'échelle de l'INSTRUCTION (cible comprise) : ``kwh = facture / p``
        # mélange les deux termes même si l'opération seule n'en voit qu'un.
        fautives = []
        for noeud in ast.walk(_arbre()):
            if isinstance(noeud, (ast.If, ast.While)):
                noeud = noeud.test
            elif not isinstance(noeud, INSTRUCTIONS_SIMPLES):
                continue
            if not any(isinstance(sous, ARITHMETIQUE)
                       for sous in ast.walk(noeud)):
                continue
            termes = _termes(noeud)
            if (any(TERME_MONTANT.search(t) for t in termes)
                    and any(TERME_ENERGIE.search(t) for t in termes)):
                fautives.append(noeud.lineno)
        self.assertEqual(fautives, [])

    def test_la_conversion_vient_du_bareme_societe(self):
        importes = {
            (noeud.module, alias.name)
            for noeud in ast.walk(_arbre())
            if isinstance(noeud, ast.ImportFrom)
            for alias in noeud.names
        }
        self.assertIn(('apps.parametres.tariff', 'kwh_depuis_facture'),
                      importes)


class SupposeTest(SimpleTestCase):
    """ACAL980 — « Ce qui est supposé » : un repli caché par entrée, sa valeur
    LUE des constantes du moteur, jamais recopiée."""

    DOSSIER = 'dossier'
    FICHE = 'fiche'

    def _liste(self, origine, societe, manquantes=()):
        from apps.calepinage.services.suppositions import (
            liste_des_suppositions)

        # ACAL2014 — la valeur dite est la longueur RETENUE (ici celle d'un dossier d'appel d'offres).
        from core.calepinage.electrique import MODULES_PAR_CHAINE

        return liste_des_suppositions({'origine': origine, 'longueur': MODULES_PAR_CHAINE}, societe,
                                      self.DOSSIER, manquantes)

    @staticmethod
    def _manquantes_sans_onduleur():
        """``Conception.manquantes`` RÉELLES de l'état d'``exemple_vide`` : 12
        modules posés (fiche module complète), AUCUN onduleur désigné — d'où
        ``electrique.onduleurs = []`` et ``chainage = null`` dans l'échantillon."""
        from apps.calepinage.services.chaines import concevoir_par_pan
        from apps.calepinage.services.electrique import temperatures_site

        conception = concevoir_par_pan(
            {'version': 2, 'zones': [{'id': 'z1', 'label': 'PAN-A', 'geometry': {
                'count': 12, 'azimuthDeg': 180.0, 'tiltDeg': 15.0}}]},
            module_specs={'vmp_v': 41.5, 'voc_v': 49.6, 'isc_a': 18.4,
                          'imp_a': 17.1, 'pmax_wc': 720.0},
            onduleur_specs={}, temperatures=temperatures_site(saisie={
                'temperature_min_c': -5.0, 'temperature_max_c': 70.0}))
        assert conception.manquantes and all(
            m.startswith('onduleur : ') for m in conception.manquantes), \
            conception.manquantes
        return conception.manquantes

    def test_fiche_incomplete_et_sans_allee_nomme_les_deux_replis(self):
        from core.calepinage.electrique import MODULES_PAR_CHAINE
        from core.calepinage.types import Parametres

        suppose = self._liste(self.DOSSIER, {})
        self.assertEqual([s['code'] for s in suppose],
                         ['longueur_chaine_dossier', 'allee_par_defaut'])
        self.assertEqual(suppose[0]['valeur'], MODULES_PAR_CHAINE)
        self.assertIn('%d modules par chaîne' % MODULES_PAR_CHAINE,
                      suppose[0]['libelle'])
        self.assertEqual(suppose[1]['valeur'], Parametres.__dataclass_fields__[
            'allee_m'].default)
        self.assertIn('0,60 m', suppose[1]['libelle'])
        # ACAL1630 (revue) — chaque repli dit OÙ le renseigner (lu par ``lienManque`` côté écran).
        self.assertEqual(suppose[0]['cible'], {'onglet': 'fiches'})
        self.assertEqual(suppose[1]['cible'], {'onglet': 'reglages', 'champ': 'allees'})
        for repli in suppose:
            self.assertEqual(sorted(repli),
                             ['champ', 'cible', 'code', 'libelle', 'valeur'])

    def test_acal1648_la_ligne_nomme_ce_qui_manque_en_mots_de_metier(self):
        from apps.calepinage.services.suppositions import liste_des_suppositions

        reglee = {'degagements': {'allee_technique_m': 0.8}}
        dossier = {'origine': self.DOSSIER, 'longueur': 16}
        sans_onduleur = liste_des_suppositions(dossier, reglee, self.DOSSIER, ('onduleur : fiche absente',))
        self.assertEqual(
            sans_onduleur[0]['libelle'],
            "Choisissez l'onduleur pour vérifier la longueur des chaînes (16 modules par défaut, à confirmer)")
        sans_module = liste_des_suppositions(dossier, reglee, self.DOSSIER, ('module : voc_v',))
        self.assertTrue(sans_module[0]['libelle'].startswith('Complétez la fiche du module pour vérifier'))
        self.assertNotIn('repli', sans_onduleur[0]['libelle'])

    def test_acal1648_contact_sans_onduleur_ni_longueur_aucun_chiffre(self):
        """ACAL1648 (D-ACAL-225) — contact sans onduleur choisi : « Choisissez l'onduleur… » sans chiffre."""
        from apps.calepinage.services.suppositions import liste_des_suppositions

        suppose = liste_des_suppositions(
            {'origine': self.DOSSIER, 'longueur': None}, {'degagements': {'allee_technique_m': 0.8}},
            self.DOSSIER, ('onduleur : fiche absente',))
        self.assertIsNone(suppose[0]['valeur'])
        self.assertEqual(suppose[0]['libelle'], "Choisissez l'onduleur pour vérifier la longueur des chaînes")
        self.assertNotRegex(suppose[0]['libelle'], r'\d|par défaut')

    def test_acal1648_le_detail_du_repli_ne_porte_plus_la_phrase_interne(self):
        # Lot 22 — `repli_longueur_dossier.detail` (avertissements de l'étape Électrique) : mots de métier.
        from apps.calepinage.services.suppositions import repli_longueur_dossier

        for dossier, attendu in ((16, 'par défaut : 16 modules, à confirmer'), (None, 'à confirmer')):
            detail = repli_longueur_dossier(dossier, self.DOSSIER)['detail']
            self.assertIn(attendu, detail)
            for interne in ('repli assumé', 'jamais présenté', 'fenêtre de tension', 'longueur de dossier'):
                self.assertNotIn(interne, detail)

    def test_fiche_complete_et_allee_reglee_liste_vide(self):
        societe = {'degagements': {'allee_technique_m': 0.8}}
        self.assertEqual(self._liste(self.FICHE, societe), [])

    def test_une_allee_reglee_retire_son_repli_seulement(self):
        societe = {'degagements': {'allee_technique_m': 0.8}}
        self.assertEqual(
            [s['code'] for s in self._liste(self.DOSSIER, societe)],
            ['longueur_chaine_dossier'])
        self.assertEqual(
            [s['code'] for s in self._liste(self.FICHE, {})],
            ['allee_par_defaut'])

    #: Décision du fondateur du 15/12/2026 — un devis à deux options qui portent deux onduleurs.
    CONCEPTION_DEUX_ONDULEURS = {'etat': 'complet', 'option_retenue': 'sans', 'valeurs': {
        'sans': {'onduleur_produit': {'valeur': 5}, 'onduleurs': {'valeur': [
            {'produit': 5, 'designation': 'Onduleur réseau 5 kW'}]}},
        'avec': {'onduleur_produit': {'valeur': 9}, 'onduleurs': {'valeur': [
            {'produit': 9, 'designation': 'Onduleur hybride 6 kW'}]}}}}

    #: N3 — le devis qui porte réellement ces deux onduleurs (un par variante).
    LIGNES_DEUX_ONDULEURS = [{'element': 'onduleur', 'variante': 'sans', 'produit': 5},
                             {'element': 'onduleur', 'variante': 'avec', 'produit': 9}]

    def _onduleur_atelier(self, produit, designation, provenance='explicite', conception=None, lignes=None,
                          lu=False):
        """``suppose[]`` rangé par le service (ce que l'empreinte hache) ; ``lu`` : tel que la VUE le sert."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services.suppositions import (_supposition_onduleur_de_l_atelier,
                                                           avec_phrases_justes)

        materiel = {'produits': {'onduleur': produit}, 'designations': {'onduleur': designation},
                    'provenances': {'onduleur': provenance}}
        lignes = self.LIGNES_DEUX_ONDULEURS if lignes is None else lignes
        devis = (SimpleNamespace(pk=1) if lignes else None, lignes, {}, bool(lignes))
        with mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage',
                        return_value=conception or self.CONCEPTION_DEUX_ONDULEURS), \
                mock.patch('apps.calepinage.services.ecart_devis._devis_du_dossier', return_value=devis):
            calepinage = SimpleNamespace(company=None, lead_id=3)
            suppose = _supposition_onduleur_de_l_atelier(materiel, calepinage)
            return avec_phrases_justes({'suppose': suppose}, calepinage)['suppose'] if lu else suppose

    def test_onduleur_choisi_dans_l_atelier_nomme_et_l_autre_option_signalee(self):
        """Décision du 15/12/2026 — la production unique se calcule avec l'onduleur CHOISI
        dans l'atelier (``resoudre_materiel`` : la désignation explicite d'abord) ; le résultat
        servi le NOMME et signale l'option du devis qui en porte un autre. Rouge sur la tête :
        la fonction n'existe pas."""
        suppose = self._onduleur_atelier(5, 'Onduleur réseau 5 kW')
        self.assertEqual(len(suppose), 1)
        entree = suppose[0]
        self.assertEqual(sorted(entree), ['champ', 'cible', 'code', 'libelle', 'valeur'])
        self.assertEqual(entree['code'], 'onduleur_de_l_atelier')
        self.assertEqual(entree['valeur'], 'Onduleur réseau 5 kW')
        self.assertEqual(entree['libelle'],
                         "production calculée avec l'onduleur choisi dans l'atelier (« Onduleur réseau 5 kW ») ; "
                         "l'option avec batterie du devis porte un autre onduleur (« Onduleur hybride 6 kW »)")
        self.assertEqual(entree['champ'], "étape Électrique de l'atelier (onduleur)")
        # Critique O (A3) — le constat mène à l'étape Électrique (la cible du contrôle « Matériel électrique »).
        from apps.calepinage.services.pret_a_envoyer import CIBLE_MATERIEL
        self.assertEqual(entree['cible'], {'etape': 'electrique', 'onglet': 'materiel-electrique', 'champ': ''})
        self.assertEqual(entree['cible'], CIBLE_MATERIEL)

    def test_onduleur_de_l_atelier_absent_des_deux_options_les_nomme_toutes_deux(self):
        libelle = self._onduleur_atelier(11, 'Onduleur réseau 8 kW')[0]['libelle']
        self.assertIn("« Onduleur réseau 8 kW »", libelle)
        self.assertIn("l'option sans batterie du devis porte un autre onduleur (« Onduleur réseau 5 kW »)", libelle)
        self.assertIn("l'option avec batterie du devis porte un autre onduleur (« Onduleur hybride 6 kW »)", libelle)

    def test_sans_devis_qui_le_porte_la_phrase_dit_la_conception_calculee(self):
        """N3 — vu à l'écran sur des dossiers SANS devis : la phrase disait « du devis » alors qu'elle lit la
        conception calculée du lead. « du devis » ne se dit que d'une option dont un devis porte cet onduleur.
        La phrase juste est posée à la LECTURE : ``suppose`` rangé reste celui que l'empreinte hache."""
        libelle = self._onduleur_atelier(11, 'Onduleur réseau 8 kW', lignes=[], lu=True)[0]['libelle']
        self.assertNotIn('devis', libelle)
        self.assertIn("la conception calculée pour ce lead propose un autre onduleur pour l'option sans batterie "
                      "(« Onduleur réseau 5 kW »)", libelle)
        # Un devis qui ne porte que l'onduleur « avec » : lui seul est dit du devis.
        libelle = self._onduleur_atelier(
            11, 'Onduleur réseau 8 kW', lu=True,
            lignes=[{'element': 'onduleur', 'variante': 'avec', 'produit': 9}])[0]['libelle']
        self.assertIn("l'option avec batterie du devis porte un autre onduleur (« Onduleur hybride 6 kW »)", libelle)
        self.assertIn("la conception calculée pour ce lead propose un autre onduleur pour l'option sans batterie",
                      libelle)

    def test_le_suppose_hache_par_l_empreinte_garde_la_phrase_d_origine(self):
        """EMPREINTE-N3 — ``empreinte_livrable`` hache ``suppose`` en entier : sans devis comme avec, le service
        rend mot pour mot la phrase d'avant N3 (un document déjà remis ne devient pas « périmé »)."""
        origine = ("production calculée avec l'onduleur choisi dans l'atelier (« Onduleur réseau 8 kW ») ; "
                   "l'option sans batterie du devis porte un autre onduleur (« Onduleur réseau 5 kW ») ; "
                   "l'option avec batterie du devis porte un autre onduleur (« Onduleur hybride 6 kW »)")
        for lignes in ([], None):
            entree, = self._onduleur_atelier(11, 'Onduleur réseau 8 kW', lignes=lignes)
            self.assertEqual(entree['libelle'], origine)

    def test_sans_onduleur_choisi_dans_l_atelier_rien_ne_change(self):
        # Sans désignation à l'étape Électrique : comportement d'aujourd'hui (l'option retenue), rien n'est dit.
        self.assertEqual(self._onduleur_atelier(5, 'Onduleur réseau 5 kW', provenance='moteur'), [])
        meme = {'etat': 'complet', 'option_retenue': 'sans', 'valeurs': {
            'sans': {'onduleur_produit': {'valeur': 5}}, 'avec': {'onduleur_produit': {'valeur': 5}}}}
        self.assertEqual(self._onduleur_atelier(5, 'Onduleur réseau 5 kW', conception=meme), [])

    def test_la_forme_est_celle_du_contrat_partage(self):
        import json

        chemin = (pathlib.Path(__file__).resolve().parent.parent
                  / 'contract_samples' / 'calepinage_resultat.json')
        exemple = json.loads(chemin.read_text(encoding='utf-8'))
        vide = exemple['exemple_vide']['suppose']
        # ``exemple_vide`` = posé, non chaîné, SANS onduleur désigné : le
        # serveur reçoit les ``manquantes`` de cette conception (ACAL1648).
        self.assertEqual(vide, self._liste(self.DOSSIER, {},
                                           self._manquantes_sans_onduleur()))
        self.assertEqual(exemple['exemple']['suppose'],
                         self._liste(self.FICHE, {}))


class SupposeServiParLaRouteTest(BaseApiCalepinage):
    """ACAL1648 — ``GET resultat/`` d'un calepinage SANS onduleur : ``suppose[]``
    porte la phrase de métier, composée avec les ``manquantes`` RÉELLES de la
    conception (module et fiche en base, ``resoudre_materiel`` jamais patché).

    Le chiffre dit est la longueur de RÉFÉRENCE, jamais inventé : celle du
    cahier des charges pour un dossier d'appel d'offres (lue ici sur la
    constante du moteur) ; aucune pour un contact sans conception — la phrase
    ne porte alors aucun chiffre (D-ACAL-225)."""

    #: Températures SAISIES : la conception n'appelle pas le service météo.
    TEMPERATURES = {'temperature_min_c': -5.0, 'temperature_max_c': 70.0}
    LAYOUT = {'pin': {'lat': 33.5731, 'lng': -7.5898}, 'zones': [{
        'id': 'z1', 'label': 'Sud', 'neededPanels': 12, 'result': {'count': 12},
        'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0}]}

    def setUp(self):
        super().setUp()
        from apps.stock.models import FicheTechnique, Produit

        self.module = Produit.objects.create(
            company=self.company, nom='Module ACAL1648 710', sku='ACAL1648-M',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'), quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=self.module, type_fiche='module',
            vmp_v=41.4, voc_v=49.3, isc_a=18.59, imp_a=17.59, pmax_wc=710.0)

    def _servi(self, **champs):
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.electrique import CLE_ENTREE

        calepinage = Calepinage.objects.create(
            company=self.company, titre='Sans onduleur', roof_layout=self.LAYOUT,
            resultat={CLE_ENTREE: dict(self.TEMPERATURES, module_produit=self.module.pk)},
            **champs)
        reponse = self.api.get(f'{url_detail(calepinage.pk)}resultat/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return calepinage, reponse.data

    def _manquantes_reelles(self, calepinage):
        from apps.calepinage.services.electrique import conception_du_calepinage

        conception, materiel, _donnees, _document = conception_du_calepinage(calepinage)
        self.assertIsNone(materiel['produits']['onduleur'])
        self.assertEqual(materiel['produits']['module'], self.module.pk)
        self.assertTrue(conception.manquantes)
        for manquante in conception.manquantes:  # la fiche du module est complète
            self.assertTrue(manquante.startswith('onduleur : '), manquante)
        return conception.manquantes

    def _longueur(self, servi):
        lignes = [s for s in servi['suppose'] if s['code'] == 'longueur_chaine_dossier']
        self.assertEqual(len(lignes), 1, servi['suppose'])
        return lignes[0]

    def test_la_route_sert_la_phrase_juste_et_le_service_garde_la_sienne(self):
        """EMPREINTE-N3 / N3 — sans devis, ``GET resultat/`` dit « la conception calculée » ; le résultat du
        service (haché par l'empreinte des documents) garde la phrase d'origine."""
        from unittest import mock

        from apps.calepinage.services.electrique import CLE_ENTREE, resultat_calepinage
        from apps.stock.models import Produit

        onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur atelier 8 kW', sku='ACAL1648-O',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'), quantite_stock=1)
        # Les deux onduleurs de la conception ne sont jamais celui de l'atelier, quel que soit l'identifiant
        # que la base donne à ce dernier (il valait 5, celui de l'option « sans », selon l'ordre des tests).
        conception = {'etat': 'complet', 'option_retenue': 'sans', 'valeurs': {
            'sans': {'onduleur_produit': {'valeur': onduleur.pk + 1000}, 'onduleurs': {'valeur': [
                {'produit': onduleur.pk + 1000, 'designation': 'Onduleur réseau 5 kW'}]}},
            'avec': {'onduleur_produit': {'valeur': onduleur.pk + 1001}, 'onduleurs': {'valeur': [
                {'produit': onduleur.pk + 1001, 'designation': 'Onduleur hybride 6 kW'}]}}}}
        with mock.patch('apps.calepinage.services.devis_retenu.conception_du_calepinage',
                        return_value=conception):
            calepinage, _ = self._servi(lead_id=self.lead.pk)
            calepinage.resultat[CLE_ENTREE]['onduleur_produit'] = onduleur.pk
            calepinage.save(update_fields=['resultat'])
            reponse = self.api.get(f'{url_detail(calepinage.pk)}resultat/')
            range_ = resultat_calepinage(calepinage)
        phrases = [next(s['libelle'] for s in suppose if s['code'] == 'onduleur_de_l_atelier')
                   for suppose in (reponse.data['suppose'], range_['suppose'])]
        self.assertIn('la conception calculée pour ce lead', phrases[0])
        self.assertNotIn('du devis', phrases[0])
        self.assertIn("l'option sans batterie du devis porte un autre onduleur", phrases[1])

    def test_dossier_d_appel_d_offres_sans_onduleur_la_phrase_et_sa_longueur_de_reference(self):
        from apps.calepinage.services.suppositions import liste_des_suppositions
        from core.calepinage.electrique import MODULES_PAR_CHAINE

        self.assertEqual(MODULES_PAR_CHAINE, 16)
        from apps.crm.models import Client

        # Un calepinage porte toujours un lead ou un client (contrainte en base).
        client = Client.objects.create(company=self.company, nom='Dossier ACAL1648')
        calepinage, servi = self._servi(appel_offre_id=4242, client=client)
        ligne = self._longueur(servi)
        self.assertEqual(
            ligne['libelle'],
            "Choisissez l'onduleur pour vérifier la longueur des chaînes "
            "(16 modules par défaut, à confirmer)")
        self.assertEqual(ligne['valeur'], MODULES_PAR_CHAINE)
        self.assertEqual(servi['electrique']['onduleurs'], [])
        self.assertEqual(servi['longueur_chaine']['origine'], 'dossier')
        # La MÊME ligne que le service nourri des manquantes RÉELLES ; une fiche
        # de module incomplète aurait dit « Complétez la fiche du module ».
        attendue = liste_des_suppositions(
            {'origine': 'dossier', 'longueur': MODULES_PAR_CHAINE}, {}, 'dossier',
            self._manquantes_reelles(calepinage))[0]
        self.assertEqual(ligne, attendue)
        for interne in ('repli', 'longueur de dossier', 'jamais présenté'):
            self.assertNotIn(interne, ligne['libelle'])

    def test_contact_sans_onduleur_ni_conception_aucun_chiffre_invente(self):
        calepinage, servi = self._servi(lead_id=self.lead.pk)
        self._manquantes_reelles(calepinage)
        ligne = self._longueur(servi)
        self.assertEqual(ligne['libelle'],
                         "Choisissez l'onduleur pour vérifier la longueur des chaînes")
        self.assertIsNone(ligne['valeur'])
        self.assertNotRegex(ligne['libelle'], r'\d|par défaut')
        self.assertIsNone(servi['longueur_chaine']['longueur'])
