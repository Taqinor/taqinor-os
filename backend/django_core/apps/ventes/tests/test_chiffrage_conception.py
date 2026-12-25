"""ACAL992 / ADEV153 — la porte unique ``chiffrer_conception`` (contrat
``contract_samples/chiffrage_conception.json``, ACAL991).

ADEV153 : le chiffrage de l'atelier est une LECTURE de la conception rangée
(``ConceptionLead``) — aucun noyau (``calculer_etude_horaire``, ``etudier_ci``,
rendu du devis) n'est appelé ; la forme des clés ne change pas. Sans conception
rangée, UNE relance part en file (``conception_ou_calcul``). SimpleTestCase : la
version rangée est une doublure à la forme du contrat ``conception_lead.json`` ;
les noyaux sont surveillés (compteur à 0).
"""
import json
import os
import re
from collections import Counter
from contextlib import ExitStack
from pathlib import Path
from types import SimpleNamespace as N
from unittest import mock

from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.stock.models import Produit
from apps.ventes import services
from apps.ventes.domain import chiffrage_conception as cc
from apps.ventes.domain import etape_composer, memo_calcul
# Module (jamais ses classes) : le chargeur ne rejoue pas ses tests ici.
from apps.ventes.tests import test_conception_lead as _tcl
from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe

CONTRAT = json.loads((Path(__file__).resolve().parents[1] / 'contract_samples'
                      / 'chiffrage_conception.json').read_text(encoding='utf-8'))
SOCIETE = N(id=7, pk=7)
LAYOUT = {'result': {'kwc': 5.0, 'panels': 10}}
FACTURES = {'facture_hiver': {'valeur': 900, 'source': 'lead'}}


def _v(valeur, unite=None, source='moteur'):
    return {'valeur': valeur, 'unite': unite, 'source': source}


def _conception(*, marche='residentiel', etat='complet', option='sans', sur_la_pose=True, entrees=None,
                nb=35, kwc=19.25, production=6047.0, economie=5100.0, autoconso=0.62, couverture=0.55):
    table = {'nb_panneaux': _v(nb, 'panneaux'), 'puissance_kwc': _v(kwc, 'kWc'),
             'production_annuelle': _v(production, 'kWh/an', 'pose' if sur_la_pose else 'moteur'),
             'autoconsommation': _v(autoconso, 'ratio'), 'couverture': _v(couverture, 'ratio'),
             'economies_annuelles': _v(economie, 'MAD/an')}
    return {'etat': etat, 'refus': None, 'marche': marche, 'option_retenue': option,
            'valeurs': {option: table}, 'niveau_regles': 15, 'version': 3, 'lead': 3,
            'entrees_utilisees': FACTURES if entrees is None else entrees}


def _calepinage(lead_id=3, devis_id=None):
    return N(pk=1, devis=None, devis_id=devis_id, lead_id=lead_id, roof_layout=LAYOUT)


class ChiffrerConceptionTest(SimpleTestCase):
    def _chiffrer(self, conception, *, en_cours=False, calepinage=None):
        """Chiffre contre la conception rangée ``conception`` ; rend ``(bloc, noyaux)`` où
        ``noyaux`` = les trois noyaux surveillés (aucun ne doit être appelé)."""
        with ExitStack() as pile:
            lecture = pile.enter_context(mock.patch(
                'apps.ventes.conception.service.conception_ou_calcul', return_value=(conception, en_cours)))
            noyaux = [pile.enter_context(mock.patch(cible)) for cible in (
                'apps.ventes.etude_horaire.calculer_etude_horaire', 'apps.ventes.domain.etude_ci.etudier_ci',
                'apps.ventes.quote_engine.builder.build_quote_data')]
            pile.enter_context(mock.patch('apps.crm.selectors.get_company_lead',
                                          return_value=N(type_installation=None)))
            bloc = services.chiffrer_conception(calepinage=calepinage or _calepinage(), company=SOCIETE)
        self.last_lecture = lecture
        return bloc, noyaux

    def test_chiffrage_egale_la_conception_rangee_sans_aucun_noyau(self):
        """ADEV153 — 35 panneaux, 6 047 kWh/an rangés : le chiffrage les rend, aucun noyau n'est
        appelé ; mutant : rappeler ``etudier_ci`` / le moteur horaire ⇒ un compteur monte."""
        bloc, noyaux = self._chiffrer(_conception())
        self.assertEqual([n.call_count for n in noyaux], [0, 0, 0])
        self.assertEqual(set(bloc), set(CONTRAT['exemple']))
        self.assertEqual(bloc['production_annuelle_kwh'],
                         {'valeur': 6047.0, 'unite': 'kWh/an', 'source': cc.SOURCE_POSE, 'etat': 'servi'})
        self.assertEqual(bloc['kwc']['valeur'], 19.25)
        economie = bloc['economie_annee1_mad']
        self.assertEqual((economie['valeur'], economie['option'], economie['etat']), (5100.0, 'sans_batterie', 'servi'))
        self.assertEqual(bloc['autoconsommation_pct']['valeur'], 62.0)
        # ACAL2022/2023 — la part production ÷ consommation de la conception est SERVIE (une seule, pour tous)
        self.assertEqual(bloc['couverture_pct'],
                         {'valeur': 55.0, 'unite': '%', 'source': 'conception', 'etat': 'servi'})
        self.assertEqual((bloc['marche'], bloc['regles_calcul'], bloc['omissions']), ('residentiel', 15, []))
        self.last_lecture.assert_called_once_with(SOCIETE, 3)

    def test_deux_appels_rendent_la_meme_reponse(self):
        un, _ = self._chiffrer(_conception())
        deux, _ = self._chiffrer(_conception())
        self.assertEqual(un, deux)

    def test_option_avec_batterie_et_production_de_la_ville(self):
        bloc, _ = self._chiffrer(_conception(option='avec', sur_la_pose=False))
        self.assertEqual(bloc['economie_annee1_mad']['option'], 'avec_batterie')
        self.assertEqual(bloc['production_annuelle_kwh']['source'], cc.SOURCE_VILLE)

    REFUS = {'livrable': False, 'stockage_refuse': None, 'verdicts_bloquants_avec': ['chargée qu’à 28,6 %']}

    def _non_livrable(self, **valeurs):
        """Une conception à deux options, la batterie retenue par le moteur et non livrable à sa taille."""
        avec = _conception(option='avec', economie=7300.0, autoconso=0.81, couverture=0.74)
        sans = _conception(option='sans')
        return dict(avec, valeurs=dict(avec['valeurs'], **sans['valeurs']),
                    livrabilite={'option': 'sans', 'avec': dict(self.REFUS)}, **valeurs)

    def test_majeur1b_batterie_non_livrable_l_economie_est_celle_de_l_option_livrable(self):
        """MAJEUR1b — l'atelier lit le verdict de la fiche du lead : batterie non livrable ⇒ les économies (et la
        part) de l'option livrable, et le verdict servi à côté. Mutant « option du moteur telle quelle » : rouge."""
        bloc, _ = self._chiffrer(self._non_livrable())
        self.assertEqual((bloc['economie_annee1_mad']['valeur'], bloc['economie_annee1_mad']['option']),
                         (5100.0, 'sans_batterie'))
        self.assertEqual((bloc['autoconsommation_pct']['valeur'], bloc['couverture_pct']['valeur']), (62.0, 55.0))
        self.assertEqual(bloc['livrabilite']['avec'], self.REFUS)
        self.assertEqual(set(bloc), set(CONTRAT['exemple_batterie_non_livrable']))

    def test_majeur1d_la_batterie_choisie_par_le_vendeur_est_gardee_avec_son_verdict(self):
        """MAJEUR1d — la batterie CHOISIE dans la pose, ou écrite sur la fiche du lead, n'est jamais retirée : ses
        chiffres restent et le verdict est servi à côté. Seule, sans choix : aucune option n'est dite retenue."""
        pose = _calepinage()
        pose.roof_layout = dict(LAYOUT, scenario='batterie')
        bloc, _ = self._chiffrer(self._non_livrable(), calepinage=pose)
        self.assertEqual((bloc['economie_annee1_mad']['valeur'], bloc['economie_annee1_mad']['option']),
                         (7300.0, 'avec_batterie'))
        self.assertIs(bloc['livrabilite']['avec']['livrable'], False)
        seule = dict(_conception(option='avec', economie=7300.0),
                     livrabilite={'option': None, 'avec': dict(self.REFUS)})
        bloc, _ = self._chiffrer(seule)
        self.assertEqual((bloc['economie_annee1_mad']['valeur'], bloc['economie_annee1_mad']['option']),
                         (7300.0, None))

    def test_p08_1_le_plan_de_la_conception_ville_est_servi(self):
        """P08-1 — une production « ville » résidentielle dit sur quel plan l'étude l'a calculée
        (inclinaison RANGÉE, plein sud = 180° boussole) ; l'atelier la compare à la pose. Lecture seule."""
        conception = _conception(sur_la_pose=False)
        conception['blocs'] = {'etude_horaire': {'inclinaison_deg': 30}}
        bloc, noyaux = self._chiffrer(conception)
        self.assertEqual(bloc['plan_conception'], {'inclinaison_deg': 30, 'azimut_deg': 180})
        self.assertEqual(bloc['plan_conception'].keys(), CONTRAT['exemple_ville']['plan_conception'].keys())
        self.assertEqual([n.call_count for n in noyaux], [0, 0, 0])
        # la pose réelle, ou une étude sans inclinaison rangée : rien n'est affirmé
        sur_la_pose = dict(_conception(), blocs=conception['blocs'])
        self.assertIsNone(self._chiffrer(sur_la_pose)[0]['plan_conception'])
        self.assertIsNone(self._chiffrer(_conception(sur_la_pose=False))[0]['plan_conception'])

    def _plan_servi(self, marche, blocs, *, option='sans', source='moteur'):
        conception = _conception(marche=marche, option=option, sur_la_pose=False)
        conception['valeurs'][option]['production_annuelle']['source'] = source
        conception['blocs'] = blocs
        return self._chiffrer(conception)[0]['plan_conception']

    def test_p08_1_le_plan_reellement_calcule_est_servi_en_residentiel(self):
        """P08-1 — le plan est celui que le calcul a lu : la pose dessinée (liste si plusieurs
        pans), le plan par défaut (inclinaison de la fiche comprise), sinon la ville ; rien
        d'inventé sur une base qui ne dit pas son plan."""
        from apps.ventes.horaire.base import bloc_base_production
        from apps.ventes.horaire.productible_pose import base_depuis_servi

        def bloc(base):
            return {'etude_horaire': {'inclinaison_deg': 20, 'base_production': base}}

        dessinee = {'source': 'pose_dessinee', 'plans': [
            {'angle_deg': 10.0, 'aspect_deg': -90.0, 'part': 0.5},
            {'angle_deg': 10.0, 'aspect_deg': 90.0, 'part': 0.5}]}
        self.assertEqual(self._plan_servi('residentiel', bloc(dessinee)), [
            {'inclinaison_deg': 10.0, 'azimut_deg': 90.0}, {'inclinaison_deg': 10.0, 'azimut_deg': 270.0}])
        # du productible servi par le plan par défaut jusqu'au bloc horaire rangé : le plan voyage
        servi = {'source': 'plan_par_defaut', 'kwh_kwc_annuel': 1500.0, 'kwh_kwc_mensuel': [125.0] * 12,
                 'pertes_et_ombrage_inclus': True, 'plan_pose': {'inclinaison_deg': 32.0, 'azimut_deg': 180.0}}
        rangee = bloc_base_production(base_depuis_servi(servi)[0])
        self.assertEqual(self._plan_servi('residentiel', bloc(rangee), source='plan_par_defaut'),
                         {'inclinaison_deg': 32.0, 'azimut_deg': 180.0})
        # une base ancienne sans son plan : rien n'est affirmé
        self.assertIsNone(self._plan_servi('residentiel', bloc({'source': 'plan_par_defaut'}),
                                           source='plan_par_defaut'))

    def test_p08_1_le_plan_reellement_calcule_est_servi_en_commercial_et_industriel(self):
        """P08-1 — C&I : la série 8 760 h dit son plan (ou ses pans), le repli en journées
        moyennes est plein sud à l'angle des tables, la pose rasante de l'option « avec » est la
        sienne ; agricole : rien."""
        from apps.ventes.moteur_ci.production import METHODE_8760, METHODE_JOURNEES_MOYENNES

        def production(methode=METHODE_8760, **cles):
            return dict({'source': 'pvgis', 'methode_autoconso': methode, 'inclinaison_deg': 15.0,
                         'azimut_deg': 45.0, 'inclinaison_supposee_deg': 20.0}, **cles)

        pans = [{'angle_deg': 10.0, 'aspect_deg': -90.0, 'part': 0.5},
                {'angle_deg': 10.0, 'aspect_deg': 90.0, 'part': 0.5}]
        plan_defaut = {'source': 'calepinage', 'plan_pose': {'inclinaison_deg': 32.0, 'azimut_deg': 180.0}}
        for marche in ('commercial', 'industriel'):
            with self.subTest(marche=marche):
                def servi(bloc, **kw):
                    return self._plan_servi(marche, {'etude_ci': {'production': bloc}}, **kw)

                self.assertEqual(servi(production()), {'inclinaison_deg': 15.0, 'azimut_deg': 225.0})
                self.assertEqual(servi(production(azimut_deg=None, plans=pans)), [
                    {'inclinaison_deg': 10.0, 'azimut_deg': 90.0}, {'inclinaison_deg': 10.0, 'azimut_deg': 270.0}])
                self.assertIsNone(servi(production(azimut_deg=None)))
                self.assertEqual(servi(production(METHODE_JOURNEES_MOYENNES)),
                                 {'inclinaison_deg': 20.0, 'azimut_deg': 180.0})
                self.assertEqual(servi(plan_defaut, source='plan_par_defaut'),
                                 {'inclinaison_deg': 32.0, 'azimut_deg': 180.0})
                rasante = self._plan_servi(marche, {
                    'etude_ci': {'production': production(), 'option_avec': {'inclinaison_retenue_deg': 10.0}},
                    'production_figee_rasante': production(inclinaison_deg=10.0, azimut_deg=0.0)}, option='avec')
                self.assertEqual(rasante, {'inclinaison_deg': 10.0, 'azimut_deg': 180.0})
        self.assertIsNone(self._plan_servi('agricole', {'etude_ci': {'production': production()}}))

    def test_p08_1_la_production_ci_range_ses_pans(self):
        """P08-1 — une étude C&I sur plusieurs pans les range (aucun azimut unique) ; sur la base
        du plan par défaut, elle range le plan de cette base."""
        from apps.parametres.pvgis_profils import SAISONS
        from apps.ventes.moteur_ci.production import HEURES_AN, bloc_production_ci

        pans = [{'angle_deg': 10.0, 'aspect_deg': a, 'part': 0.5} for a in (-90.0, 90.0)]
        communs = {'productible_mensuel': [120.0] * 12, 'derate': 1.0, 'coordonnees_figees': None,
                   'formes_saison': {s: [1 / 24] * 24 for s in SAISONS}}
        plan = {'angle_deg': 10.0, 'aspect_deg': None, 'montage': 'free', 'source_angle': 'x', 'plans': pans}
        serie = {'kwh_kwc': [0.1] * HEURES_AN, 'annees': []}
        self.assertEqual(bloc_production_ci(serie=serie, plan=plan, **communs)[0]['plans'], pans)
        plan_pose = {'inclinaison_deg': 32.0, 'azimut_deg': 180.0}
        calepinage = {'id': 'plan_par_defaut', 'kwh_kwc_mensuel': [125.0] * 12, 'plan_pose': plan_pose}
        self.assertEqual(bloc_production_ci(calepinage=calepinage, **communs)[0]['plan_pose'], plan_pose)

    def test_adev155_production_du_plan_par_defaut_jamais_dite_de_la_ville(self):
        """ADEV155 (niveau 15) — la conception rangée d'un lead sans toit tracé reste servie quand
        un calepinage SANS pose est ouvert (empreinte inchangée : ``calepinage_du_lead`` ne pose
        de toit qu'avec un ``layout_hash``) ; sa production vient du plan par défaut : le chiffrage
        le dit, jamais « standard_ville ». Mutant « pose sinon ville » : rouge."""
        conception = _conception(sur_la_pose=False)
        conception['valeurs']['sans']['production_annuelle']['source'] = 'plan_par_defaut'
        bloc, _ = self._chiffrer(conception)
        self.assertEqual(bloc['production_annuelle_kwh']['source'], cc.SOURCE_PLAN_PAR_DEFAUT)
        self.assertEqual(cc.SOURCE_PLAN_PAR_DEFAUT, 'plan_par_defaut')

    def test_sans_conception_une_relance_part_une_fois(self):
        """ADEV153 — sans version rangée, ``conception_ou_calcul`` met UNE relance en file
        (jamais un calcul dans la requête) ; le bloc dit « premier calcul en cours », jamais un zéro."""
        with ExitStack() as pile:
            pile.enter_context(mock.patch('apps.ventes.selectors_conception.conception_courante', return_value=None))
            file = pile.enter_context(mock.patch('apps.ventes.conception.receivers.mettre_en_file',
                                                 return_value='lancee'))
            noyaux = [pile.enter_context(mock.patch(cible)) for cible in (
                'apps.ventes.etude_horaire.calculer_etude_horaire', 'apps.ventes.domain.etude_ci.etudier_ci')]
            pile.enter_context(mock.patch('apps.crm.selectors.get_company_lead',
                                          return_value=N(type_installation=None)))
            bloc = services.chiffrer_conception(calepinage=_calepinage(), company=SOCIETE)
        file.assert_called_once()
        self.assertEqual(file.call_args.kwargs['origine'], 'remplissage')
        self.assertEqual([n.call_count for n in noyaux], [0, 0])
        self.assertEqual({bloc[c]['etat'] for c in cc.UNITES}, {'omis'})
        self.assertEqual({bloc[c]['valeur'] for c in cc.UNITES}, {None})
        self.assertEqual({o['motif'] for o in bloc['omissions']}, {cc.MOTIF_EN_COURS})
        self.assertEqual(set(bloc), set(CONTRAT['exemple']))

    def test_acal2023_le_motif_en_cours_est_reconnu_par_l_ecran(self):
        """ACAL2023 — l'écran (``tuilesClient``) reconnaît « calcul en cours » par le TEXTE du motif
        de la production (``/en cours/i``) : le motif servi sans conception rangée doit le porter."""
        with ExitStack() as pile:
            pile.enter_context(mock.patch('apps.ventes.selectors_conception.conception_courante', return_value=None))
            pile.enter_context(mock.patch('apps.ventes.conception.receivers.mettre_en_file', return_value='lancee'))
            pile.enter_context(mock.patch('apps.crm.selectors.get_company_lead',
                                          return_value=N(type_installation=None)))
            bloc = services.chiffrer_conception(calepinage=_calepinage(), company=SOCIETE)
        motif = next(o['motif'] for o in bloc['omissions'] if o['grandeur'] == 'production_annuelle_kwh')
        self.assertRegex(motif, r'(?i)en cours')

    def test_acal1314_calcul_non_lance_dit_en_clair(self):
        """ACAL1314 — sans version rangée et la mise en file en échec, rien ne calcule : le bloc ne
        dit jamais « en cours » (l'écran « Montrer au client » le reprendrait), il dit l'échec."""
        bloc, _ = self._chiffrer(None, en_cours=False)
        self.assertEqual({bloc[c]['etat'] for c in cc.UNITES}, {'indisponible'})
        self.assertEqual({bloc[c]['valeur'] for c in cc.UNITES}, {None})
        motifs = {o['motif'] for o in bloc['omissions']}
        self.assertEqual(len(motifs), 1)
        self.assertNotRegex(motifs.pop(), r'(?i)en cours')
        self.assertIs(bloc['recalcul_en_cours'], False)

    def test_sans_facture_economie_omise(self):
        """D-ACAL-40 : une conception bâtie sans consommation connue sert la production, jamais
        une économie ni une autoconsommation de profil supposé."""
        bloc, _ = self._chiffrer(_conception(entrees={'ville': {'valeur': 'Rabat', 'source': 'lead'}}))
        self.assertEqual(set(bloc), set(CONTRAT['exemple_sans_facture']))
        self.assertEqual(bloc['production_annuelle_kwh']['etat'], 'servi')
        self.assertEqual(bloc['economie_annee1_mad'], CONTRAT['exemple_sans_facture']['economie_annee1_mad'])
        self.assertEqual(bloc['omissions'], CONTRAT['exemple_sans_facture']['omissions'])

    def test_refus_non_servi_agricole_et_sans_lead(self):
        refusee = dict(_conception(), etat='refus',
                       refus={'code': 'localisation_inconnue', 'message': 'Ville inconnue'})
        bloc, _ = self._chiffrer(refusee)
        self.assertEqual({bloc[c]['etat'] for c in cc.UNITES}, {'indisponible'})
        self.assertEqual(bloc['omissions'][0]['motif'], 'Ville inconnue')
        agricole, _ = self._chiffrer(_conception(marche='agricole'))
        attendu = dict(CONTRAT['exemple_agricole'], regles_calcul=agricole['regles_calcul'])
        self.assertEqual(agricole, attendu)
        sans, noyaux = self._chiffrer(None, calepinage=_calepinage(lead_id=None))
        self.assertEqual({sans[c]['etat'] for c in cc.UNITES}, {'non_servi'})
        self.assertEqual(sans['omissions'][0]['motif'], cc.MOTIF_SANS_LEAD)

    def test_acal1239_sans_devis_puis_avec_devis_meme_economie(self):
        """ACAL1239 — 8 panneaux, un bloc horaire : l'économie année 1 de l'atelier (conception rangée,
        ``conception/valeurs._bilan``), sans puis avec devis lié, égale celle du PDF
        (``pricing.calculate_savings_roi`` sur le MÊME bloc) à l'arrondi près du PDF."""
        from apps.ventes.conception.valeurs import _bilan
        from apps.ventes.quote_engine.pricing import calculate_savings_roi

        mois = [{'production_kwh': 400.0, 'economie_sans_mad': 425.37, 'economie_avec_mad': 470.12}] * 12
        bloc = {'kwc': 5.68, 'mois': mois, 'annuel': {
            'production_kwh': 4800.0, 'consommation_kwh': 5200.0, 'economie_sans_mad': 5104.44,
            'economie_avec_mad': 5641.44, 'taux_autoconso_sans': 0.61, 'taux_autoconso_avec': 0.74}}
        economie = _bilan(N(marche='residentiel', etude_params={'etude_horaire': bloc}), 'sans')[4]
        atelier = [self._chiffrer(_conception(nb=8, kwc=5.68, economie=economie), calepinage=_calepinage(
            devis_id=devis))[0]['economie_annee1_mad']['valeur'] for devis in (None, 42)]
        pdf = calculate_savings_roi(5.68, 60000.0, 80000.0, etude_horaire=bloc)['eco_s_ann']
        self.assertEqual([round(a) for a in atelier], [pdf, pdf])

    def test_lot58_recalcul_en_cours_seulement_quand_une_relance_est_vraiment_en_file(self):
        """Lot 58 (rejeu 25) — ``recalcul_en_cours`` dit à l'écran qu'une file recalcule la conception : il relit tant
        que c'est vrai. ``perimee`` seul ne le dit pas (``_perimee`` rend vrai même quand ``mettre_en_file`` échoue) :
        vrai seulement si la version est périmée ET qu'une relance est en file ou en cours (``relance_en_file``, le
        marqueur du même porteur). Sans version : premier calcul parti. Mutant « perimee seul » : rouge."""
        for perimee, en_file, attendu in ((True, True, True), (True, False, False), (False, True, False)):
            with self.subTest(perimee=perimee, en_file=en_file), mock.patch(
                    'apps.ventes.conception.receivers.relance_en_file', return_value=en_file) as marqueur:
                bloc, _ = self._chiffrer(dict(_conception(), perimee=perimee))
            self.assertIs(bloc['recalcul_en_cours'], attendu)
            self.assertEqual(bloc['kwc']['valeur'], 19.25)  # valeurs rangées toujours servies
            if perimee:
                marqueur.assert_called_once_with(SOCIETE.pk, lead_id=3)
        for en_cours in (True, False):
            self.assertIs(self._chiffrer(None, en_cours=en_cours)[0]['recalcul_en_cours'], en_cours)

    def test_une_lecture_en_echec_est_indisponible_jamais_une_exception(self):
        with mock.patch('apps.ventes.conception.service.conception_ou_calcul', side_effect=RuntimeError('panne')), \
                mock.patch('apps.crm.selectors.get_company_lead', return_value=N(type_installation=None)):
            echec = services.chiffrer_conception(calepinage=_calepinage(), company=SOCIETE)
        self.assertEqual({echec[c]['etat'] for c in cc.UNITES}, {'indisponible'})
        self.assertEqual(echec['omissions'][0]['motif'], cc.MOTIF_ECHEC)


class ACAL1239AtelierPuisDevisEnBaseTest(
        _tcl._emprunt(_tcl.RelanceConceptionTests, '_relancer'), _tcl._emprunt(_tcl.ServirConceptionTests, '_api'),
        _tcl._emprunt(_tcl.FigeageDevisAutoTests, *_tcl._FABRIQUES), TestCase):
    """ACAL1239 — en base : lead résidentiel avec factures, calepinage de 8 panneaux SANS devis ⇒
    l'économie année 1 de ``chiffrer_conception`` ; puis « Générer le devis »
    (``calepinage.services.devis.generer_devis``) ⇒ l’économie de la MÊME option (``eco_a_ann``) : égales à
    l'arrondi du PDF. Seul le productible SERVI de la pose est doublé, le même des deux côtés
    (``selectors_devis``) ; conception, devis et rendu sont réels."""

    KWH_KWC = [110.0, 120.0, 150.0, 165.0, 180.0, 185.0, 190.0, 180.0, 155.0, 135.0, 115.0, 105.0]

    def _atelier_puis_devis(self, relire=False, scenario='batterie'):
        """Le parcours : (chiffrage de l'atelier sans devis, devis généré, données de son PDF) ;
        ``relire`` ajoute les secondes lectures (atelier avec devis lié deux fois, PDF une seconde fois).
        ``scenario`` : l'option que le vendeur a écrite dans la pose, ``None`` s'il n'a rien choisi."""
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.devis import generer_devis
        from apps.ventes.coherence.contexte import rendu_sans_reseau
        from apps.ventes.conception import porte_calepinage as P
        from apps.ventes.domain.geometrie import layout_hash
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe

        company, lead = self._cas('res_facture_dirhams')
        _reglages_de_la_societe(company)
        user = self._utilisateur(company)
        layout = {'panelWatt': 550, 'result': {'panels': 8, 'kwc': 4.4}, **({'scenario': scenario} if scenario else {})}
        calepinage = Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Toit ACAL1239',
                                               roof_layout=layout, layout_hash=layout_hash(layout))
        servi = {'perime': False, 'motif': '', 'source': 'calepinage_enregistre', 'kwc_simule': None,
                 'kwh_kwc_annuel': sum(self.KWH_KWC), 'kwh_kwc_mensuel': list(self.KWH_KWC), 'complete': True,
                 'pertes_et_ombrage_inclus': True}
        pose = {'nb_panneaux': 8, 'kwc': None, 'complete': True, 'a_la_main': False,
                'empreinte_pose': 'e' * 64, 'manquants': [], 'module_produit': None}
        with ExitStack() as pile:
            pile.enter_context(mock.patch.object(P, 'pose_du_calepinage', return_value=pose))
            for nom in ('productible_pose_du_calepinage', 'productible_pose_servi'):
                pile.enter_context(mock.patch('apps.calepinage.selectors_devis.' + nom, return_value=servi))
            self._relancer(lead, company, _tcl._declencheur('pose_enregistree'), calepinage_id=calepinage.pk)
            atelier = services.chiffrer_conception(calepinage=calepinage, company=company)
            self.ecrans = [self._les_deux_ecrans(user, lead, calepinage)]
            with self.captureOnCommitCallbacks(execute=True):
                devis, cree = generer_devis(calepinage, user=user, confirmer_taille=True)
            self.ecrans.append(self._les_deux_ecrans(user, lead, calepinage))
            with rendu_sans_reseau():
                rendu = build_quote_data(devis, {})
                relus = []
                if relire:
                    calepinage.refresh_from_db()
                    relus = [services.chiffrer_conception(calepinage=calepinage, company=company) for _ in range(2)]
                    relus.append(build_quote_data(type(devis).objects.get(pk=devis.pk), {}))
        self.assertTrue(cree)
        return atelier, devis, rendu, relus

    def test_acal1239_relire_le_devis_genere_meme_chiffrage_d_economie(self):
        """ACAL1239 — persistance « relire ⇒ même chiffrage » : une fois le devis généré, l'atelier relu
        DEUX fois (devis lié, calepinage relu en base) sert la même économie année 1 et la même production
        qu'avant la génération, et le PDF relu depuis la base porte le même ``eco_s_ann``."""
        atelier, devis, rendu, (relu_1, relu_2, pdf_relu) = self._atelier_puis_devis(relire=True)
        self.assertEqual(relu_1, relu_2)
        self.assertEqual(relu_1['economie_annee1_mad']['etat'], 'servi', relu_1)
        self.assertEqual(relu_1['economie_annee1_mad']['option'], 'avec_batterie', relu_1)  # choix du vendeur
        self._la_batterie_choisie_dit_son_verdict(relu_1)
        self.assertEqual(round(relu_1['economie_annee1_mad']['valeur']), rendu['eco_a_ann'])
        self.assertEqual(round(relu_1['economie_annee1_mad']['valeur']),
                         round(atelier['economie_annee1_mad']['valeur']))
        self.assertEqual(round(relu_1['production_annuelle_kwh']['valeur']),
                         round(atelier['production_annuelle_kwh']['valeur']))
        self.assertEqual((pdf_relu['eco_a_ann'], pdf_relu['prod_kwh']), (rendu['eco_a_ann'], rendu['prod_kwh']))

    def test_acal1239_atelier_puis_devis_genere_meme_economie_annee_1(self):
        atelier, devis, rendu, _relus = self._atelier_puis_devis()
        quote = rendu.get('quote') if isinstance(rendu.get('quote'), dict) else rendu
        economie = atelier['economie_annee1_mad']
        self.assertEqual(devis.lignes.get(designation='Panneau Jinko 550W').quantite, 8)
        self.assertEqual(atelier['production_annuelle_kwh']['source'], 'calepinage_enregistre', atelier)
        self.assertEqual(economie['etat'], 'servi', atelier)
        self.assertEqual(economie['option'], 'avec_batterie', atelier)  # choix écrit du vendeur, gardé
        self._la_batterie_choisie_dit_son_verdict(atelier)
        self.assertEqual(round(economie['valeur']), quote['eco_a_ann'])
        self.assertEqual(round(atelier['production_annuelle_kwh']['valeur']), quote['prod_kwh'])
        self.assertNotEqual((devis.etude_params or {}).get('recommended_option'), 'Sans batterie')

    def _la_batterie_choisie_dit_son_verdict(self, chiffrage):
        """MAJEUR1d — le vendeur a écrit « batterie » : son choix reste, le verdict du moteur et sa raison
        sont servis à côté (jamais une batterie muette, jamais retirée sans le dire)."""
        verdict = chiffrage['livrabilite']
        self.assertIs(verdict['avec']['livrable'], False, verdict)
        self.assertTrue(verdict['avec']['verdicts_bloquants_avec'] or verdict['avec']['stockage_refuse'], verdict)

    def test_majeur1d_batterie_non_livrable_ni_l_atelier_ni_le_devis_ne_la_retiennent(self):
        """MAJEUR1d — le vendeur n'a RIEN choisi et la batterie n'est pas livrable à cette taille : l'atelier
        montre « sans batterie », et le devis généré garde ses deux options en recommandant la même, avec la
        même économie. Relire ne change rien."""
        from apps.ventes.utils.options import deux_options_declarees

        atelier, devis, rendu, (relu, _relu_2, pdf_relu) = self._atelier_puis_devis(relire=True, scenario=None)
        devis.refresh_from_db()
        self._la_batterie_choisie_dit_son_verdict(atelier)
        self.assertTrue(deux_options_declarees(devis))
        self.assertEqual(devis.etude_params.get('recommended_option'), 'Sans batterie')
        self.assertEqual((rendu['recommended'], pdf_relu['recommended']), ('Sans batterie',) * 2)
        for lu in (atelier, relu):
            self.assertEqual(lu['economie_annee1_mad']['option'], 'sans_batterie', lu)
            self.assertEqual(round(lu['economie_annee1_mad']['valeur']), rendu['eco_s_ann'])

    def _les_deux_ecrans(self, user, lead, calepinage):
        """Les réponses que lisent la fiche du lead et l'atelier, sur le MÊME dossier."""
        lues = [self._api(user).get('/api/django/' + url) for url in (
            'ventes/conception/%d/' % lead.pk, 'calepinage/calepinages/%d/design-context/' % calepinage.pk)]
        self.assertEqual([lu.status_code for lu in lues], [200, 200])
        return [lu.json() for lu in lues]

    def _meme_dossier_meme_verdict(self, scenario, option, libelle):
        """D-ACAL-366 — même lead, même calepinage, avant puis après « Générer le devis » : la fiche du lead et
        l'atelier disent la même option retenue, le même verdict et les mêmes économies ; le devis recommande la
        même."""
        _atelier, _devis, rendu, _relus = self._atelier_puis_devis(scenario=scenario)
        for moment, (fiche, atelier) in zip(('avant', 'après'), self.ecrans):
            with self.subTest(moment=moment):
                economie, verdict = atelier['chiffrage']['economie_annee1_mad'], fiche['livrabilite']
                self.assertIs(verdict['avec']['livrable'], False, verdict)
                self.assertEqual(atelier['chiffrage']['livrabilite'], verdict)
                self.assertEqual((verdict['option'], economie['option']), (option, option + '_batterie'))
                self.assertEqual(economie['valeur'], fiche['valeurs'][option]['economies_annuelles']['valeur'])
        self.assertEqual(rendu['recommended'], libelle)

    def test_majeur1d_fiche_et_atelier_du_meme_dossier_batterie_jamais_retenue_seule(self):
        self._meme_dossier_meme_verdict(None, 'sans', 'Sans batterie')

    def test_majeur1d_fiche_et_atelier_du_meme_dossier_batterie_choisie_par_le_vendeur(self):
        self._meme_dossier_meme_verdict('batterie', 'avec', 'Avec batterie')

    def test_majeur1d_un_devis_envoye_n_est_jamais_reecrit(self):
        """MAJEUR1d — la recommandation ne se corrige que sur un brouillon : un devis envoyé, accepté, refusé
        ou expiré garde sa version rangée au caractère près, comme un choix écrit par le vendeur."""
        from apps.ventes.conception.recommandation import recommander_l_option_livrable
        from apps.ventes.models import Devis

        _atelier, devis, _rendu, _relus = self._atelier_puis_devis(scenario=None)
        etude = dict(Devis.objects.get(pk=devis.pk).etude_params)
        for cle in ('recommended_option', 'recommended_option_auto'):  # un devis d'avant : aucune recommandation
            etude.pop(cle, None)
        for statut in ('envoye', 'accepte', 'refuse', 'expire'):
            Devis.objects.filter(pk=devis.pk).update(statut=statut, etude_params=etude)
            photo = _tcl._photo_devis(devis.pk)
            recommander_l_option_livrable(Devis.objects.get(pk=devis.pk))
            self.assertEqual(_tcl._photo_devis(devis.pk), photo, statut)
        choisi = dict(etude, recommended_option='Avec batterie')
        Devis.objects.filter(pk=devis.pk).update(statut='brouillon', etude_params=choisi)
        recommander_l_option_livrable(Devis.objects.get(pk=devis.pk))
        self.assertEqual(Devis.objects.get(pk=devis.pk).etude_params, choisi)


class R27FactureCorrigeeApresLaSimulationTest(
        _tcl._emprunt(_tcl.BrouillonsSuiventLaConceptionTests, 'setUp'),
        _tcl._emprunt(_tcl.RelanceConceptionTests, '_relancer'), _tcl._emprunt(_tcl.ServirConceptionTests, '_api'),
        _tcl._emprunt(_tcl.FigeageDevisAutoTests, *_tcl._FABRIQUES[1:]), TestCase):
    """R27-6 — le devis né de la simulation (``generer_devis``, sans ``conception_source``), puis la
    facture du lead corrigée : la fiche du lead ne dit « d'après le devis X » qu'avec les chiffres
    RANGÉS de X. Brouillon intact : ses études suivent (lignes inchangées, une option reste une).
    Devis parti : jamais touché, et la fiche dit « avec la nouvelle facture » et ce que X porte encore."""

    def _devis_de_la_simulation(self):
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.devis import generer_devis
        from apps.ventes import tasks
        from apps.ventes.conception import porte_calepinage
        from apps.ventes.domain.geometrie import layout_hash
        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe

        company, lead = self._cas('res_facture_dirhams')
        _reglages_de_la_societe(company)
        user = self._utilisateur(company)
        kwh = ACAL1239AtelierPuisDevisEnBaseTest.KWH_KWC
        layout = {'scenario': 'batterie', 'panelWatt': 550, 'result': {'panels': 8, 'kwc': 4.4}}
        calepinage = Calepinage.objects.create(company=company, lead_id=lead.pk, titre='Toit',
                                               roof_layout=layout, layout_hash=layout_hash(layout))
        servi = {'perime': False, 'motif': '', 'source': 'calepinage_enregistre', 'kwc_simule': None,
                 'kwh_kwc_annuel': sum(kwh), 'kwh_kwc_mensuel': list(kwh), 'complete': True,
                 'pertes_et_ombrage_inclus': True}
        pose = {'nb_panneaux': 8, 'kwc': None, 'complete': True, 'a_la_main': False,
                'empreinte_pose': 'e' * 64, 'manquants': [], 'module_produit': None}
        pile = ExitStack()
        self.addCleanup(pile.close)
        pile.enter_context(mock.patch.object(porte_calepinage, 'pose_du_calepinage', return_value=pose))
        for nom in ('productible_pose_du_calepinage', 'productible_pose_servi'):
            pile.enter_context(mock.patch('apps.calepinage.selectors_devis.' + nom, return_value=servi))
        self._relancer(lead, company, _tcl._declencheur('pose_enregistree'), calepinage_id=calepinage.pk)
        with self.captureOnCommitCallbacks(execute=True):
            devis, _cree = generer_devis(calepinage, user=user, confirmer_taille=True)
        tasks.task_suivre_la_conception(company_id=company.pk, lead_id=lead.pk)
        return company, lead, user, devis, calepinage

    def _facture_corrigee(self, company, lead, calepinage):
        """La facture corrigée APRÈS la simulation, la relance du vrai chemin, puis LA tâche de suivi
        (sa mise en file est doublée par ``setUp`` : elle est jouée ici telle quelle)."""
        from decimal import Decimal

        from apps.crm.models import Lead
        from apps.ventes import tasks

        Lead.objects.filter(pk=lead.pk).update(facture_hiver=Decimal('1500'))
        lead.refresh_from_db()
        self._relancer(lead, company, _tcl._declencheur(
            'lead_entrees_modifiees', facture_hiver=(Decimal('1800'), Decimal('1500'))), calepinage_id=calepinage.pk)
        tasks.task_suivre_la_conception(company_id=company.pk, lead_id=lead.pk)

    def _fiche(self, user, lead):
        reponse = self._api(user).get('/api/django/ventes/conception/%d/' % lead.pk)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        tables = {option: table for option, table in reponse.data['valeurs'].items() if 'payback' in table}
        self.assertTrue(tables, reponse.data)
        return reponse.data, tables

    @staticmethod
    def _economie_rangee(devis_id, option):
        """L'économie annuelle que le devis PORTE (ses études rangées, celles de son PDF)."""
        from apps.ventes.conception.valeurs import _bilan
        from apps.ventes.models import Devis

        return _bilan(N(marche='residentiel', etude_params=Devis.objects.get(pk=devis_id).etude_params), option)[4]

    def test_r27_6_brouillon_intact_suit_la_facture_lignes_et_option_gardees(self):
        from apps.ventes.conception.brouillons import empreinte_des_lignes
        from apps.ventes.models import Devis
        from apps.ventes.utils.options import deux_options_declarees

        company, lead, user, devis, calepinage = self._devis_de_la_simulation()
        lignes, deux = empreinte_des_lignes(devis), deux_options_declarees(devis)
        self._facture_corrigee(company, lead, calepinage)
        fiche, tables = self._fiche(user, lead)
        self.assertEqual(fiche['payback_devis']['devis_ref'], devis.reference)
        for option, table in tables.items():
            rangee = round(self._economie_rangee(devis.pk, option))
            self.assertEqual(round(table['economies_annuelles']['valeur']), rangee, (option, table))
            self.assertEqual((table['payback']['source'], round(table['payback']['economie_annuelle'])),
                             ('devis', rangee), (option, table['payback']))
        relu = Devis.objects.get(pk=devis.pk)
        self.assertEqual((empreinte_des_lignes(relu), deux_options_declarees(relu), relu.statut),
                         (lignes, deux, Devis.Statut.BROUILLON))

    def _devis_parti(self, statut):
        from apps.ventes.models import Devis

        company, lead, user, devis, calepinage = self._devis_de_la_simulation()
        Devis.objects.filter(pk=devis.pk).update(statut=statut)
        photo = _tcl._photo_devis(devis.pk)
        self._facture_corrigee(company, lead, calepinage)
        self.assertEqual(_tcl._photo_devis(devis.pk), photo)
        return user, lead, devis

    def _fiche_dit_la_nouvelle_facture(self, statut):
        user, lead, devis = self._devis_parti(statut)
        fiche, tables = self._fiche(user, lead)
        self.assertEqual(fiche['payback_devis']['devis_ref'], devis.reference)
        for option, table in tables.items():
            payback, rangee = table['payback'], round(self._economie_rangee(devis.pk, option))
            self.assertNotEqual(round(table['economies_annuelles']['valeur']), rangee)
            self.assertNotEqual(payback['source'], 'devis', payback)
            self.assertEqual((payback['devis']['reference'], round(payback['devis']['economie_annuelle'])),
                             (devis.reference, rangee), payback)
            self.assertIsNotNone(payback['devis']['valeur'], payback)
            self.assertIn('nouvelle facture', payback['phrase'])
            self.assertIn(devis.reference, payback['phrase'])

    def test_r27_6_devis_envoye_jamais_touche_la_fiche_dit_la_nouvelle_facture(self):
        self._fiche_dit_la_nouvelle_facture('envoye')

    def test_r27_6_devis_accepte_jamais_touche_la_fiche_dit_la_nouvelle_facture(self):
        self._fiche_dit_la_nouvelle_facture('accepte')

    def test_r27_6_devis_refuse_jamais_touche(self):
        self._devis_parti('refuse')

    def test_r27_6_devis_expire_jamais_touche(self):
        self._devis_parti('expire')

    def test_r27_6_t2_le_montant_du_brouillon_suit_la_facture_et_son_historique_le_dit(self):
        """Lot 64 (T2) — le montant annuel d'un brouillon qui change sans clic après la facture corrigée est
        la mise à jour VOULUE (R27-6, D-ACAL-228) : seule l'économie bouge ; lignes (onduleur compris), options
        et total gardés. L'historique du devis le dit en clair, montants d'avant et d'après. Mutant : la note
        jamais écrite ⇒ rouge."""
        from apps.ventes.conception.brouillons import _economies_portees, empreinte_des_lignes
        from apps.ventes.models import Devis
        from apps.ventes.selectors_conception import _mad

        company, lead, user, devis, calepinage = self._devis_de_la_simulation()
        options = list(_economies_portees(devis))  # les options que le devis porte
        avant = {o: self._economie_rangee(devis.pk, o) for o in options}
        lignes, total = empreinte_des_lignes(devis), devis.total_ttc
        self._facture_corrigee(company, lead, calepinage)
        apres = {o: self._economie_rangee(devis.pk, o) for o in options}
        self.assertTrue(options and all(round(avant[o]) != round(apres[o]) for o in options), (avant, apres))
        relu = Devis.objects.get(pk=devis.pk)
        self.assertEqual((empreinte_des_lignes(relu), relu.total_ttc), (lignes, total))
        notes = [a.body for a in relu.activites.all() if 'nouvelle facture' in (a.body or '')]
        self.assertEqual(len(notes), 1, [a.body for a in relu.activites.all()])
        for o in options:
            self.assertIn('%s MAD par an, contre %s' % (_mad(apres[o]), _mad(avant[o])), notes[0])
        self.assertIn('lignes, onduleur et total du devis inchangés', notes[0])


class VilleSansLeadTests(_tcl._emprunt(_tcl.FigeageDevisAutoTests, 'setUp', '_patcher', '_utilisateur',
                                       '_residentiel', '_ci', '_agricole', '_fiches_residentielles',
                                       '_site_isole', '_structures', '_fiches_ci', '_cas'),
                         _tcl._emprunt(_tcl.ServirConceptionTests, '_api', '_autre_societe'), TestCase):
    """R11-20 — l'aperçu d'un devis sans lead."""

    def test_apercu_sans_lead_la_ville_vient_du_client_ou_du_champ_ville(self):
        """R11-20 — sans lead, la ville est celle du client choisi (adresse) ; sans
        elle, le refus nomme le champ « Ville » du devis et sert la liste des
        villes du moteur ; la ville saisie chiffre. Jamais le client d'une autre
        société."""
        from apps.crm.models import Client
        from apps.parametres.pvgis_profils import ancre_de_reference

        company, _lead = self._cas('res_facture_dirhams')
        _tcl._reglages_de_la_societe(company)
        api = self._api(self._utilisateur(company))
        base = {'type_installation': 'residentiel', 'facture_hiver': 1800}

        situe = Client.objects.create(company=company, nom='Client situe', adresse='12 rue X, Casablanca')
        reponse = api.post(_tcl.URL_APERCU, {'client': situe.pk, 'entrees': base}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertEqual(reponse.json()['etat'], 'complet')

        muet = Client.objects.create(company=company, nom='Client sans ville')
        refus = api.post(_tcl.URL_APERCU, {'client': muet.pk, 'entrees': base}, format='json')
        self.assertEqual(refus.status_code, 200, refus.content[:300])
        dit = refus.json()['refus']
        self.assertEqual(dit['champ'], 'ville')
        self.assertIn('champ « Ville » du devis', dit['message'])
        self.assertNotIn('du lead', dit['message'])
        villes = dit['villes']
        self.assertIn('Casablanca', villes)
        self.assertEqual([v for v in villes if ancre_de_reference(v) is None], [])

        saisie = api.post(_tcl.URL_APERCU, {'client': muet.pk, 'entrees': dict(base, ville='Casablanca')},
                          format='json')
        self.assertEqual(saisie.status_code, 200, saisie.content[:300])
        self.assertEqual(saisie.json()['valeurs'], reponse.json()['valeurs'])

        _autre, lead_b = self._autre_societe()
        etranger = Client.objects.create(company=lead_b.company, nom='Ailleurs', adresse='Casablanca')
        self.assertEqual(api.post(_tcl.URL_APERCU, {'client': etranger.pk, 'entrees': base},
                                  format='json').status_code, 404)


# ─── Lot 69 — aperçu du générateur : mêmes chiffres, moins de requêtes ───
# Lot 69 (lenteurs) — l'aperçu de la conception va plus vite SANS changer un chiffre.
#
# * :class:`ApercuIdentiqueTests` : la réponse COMPLÈTE de ``POST conception/apercu/``
#   est comparée champ par champ à un golden capturé AVANT les gains.
# * :class:`ApercuRequetesTests` : bornes de requêtes, et aucune taille composée deux fois
#   pour les mêmes arguments dans UN aperçu.
#
# Un golden ne se met à jour que sur demande (``UPDATE_GOLDEN=1``), jamais pour faire
# passer un gain. Fabriques : celles de ``test_conception_lead`` (module, jamais la
# classe : le chargeur la rejouerait).

DOSSIER = Path(__file__).resolve().parent / 'golden' / 'lot69_apercu'
#: L'empreinte du calcul porte celle du catalogue, donc des identifiants de base ;
#: ``*_produit*`` porte l'identifiant du produit choisi (instable d'une base à l'autre).
CLES_SUR_IDS = re.compile(r'produit(_id)?$')

EMPREINTE = re.compile(r'^[0-9a-f]{64}$')

FABRIQUES = ('setUp', '_patcher', '_utilisateur', '_residentiel', '_ci', '_agricole', '_fiches_residentielles',
             '_site_isole', '_structures', '_fiches_ci', '_cas')


def _masquer(noeud):
    """Masque les seuls identifiants de base ; toute autre valeur reste figée."""
    if isinstance(noeud, dict):
        sortie = {}
        for cle, valeur in noeud.items():
            if CLES_SUR_IDS.search(cle) and isinstance(valeur, dict) and isinstance(valeur.get('valeur'), int):
                sortie[cle] = dict(_masquer(valeur), valeur='<id>')
            elif cle in ('empreinte', '_empreinte') and valeur:
                sortie[cle] = '<empreinte>'
            elif CLES_SUR_IDS.search(cle) and isinstance(valeur, int) and not isinstance(valeur, bool):
                sortie[cle] = '<id>'
            elif cle == 'produits' and isinstance(valeur, dict):  # ``composition_imposee.produits`` : {rôle: id}
                sortie[cle] = {role: '<id>' if isinstance(v, int) else _masquer(v) for role, v in valeur.items()}
            else:
                sortie[cle] = _masquer(valeur)
        return sortie
    if isinstance(noeud, str) and EMPREINTE.match(noeud):
        return '<empreinte>'
    return [_masquer(v) for v in noeud] if isinstance(noeud, list) else noeud


class _Apercu(_tcl._emprunt(_tcl.FigeageDevisAutoTests, *FABRIQUES)):
    def _preparer(self, cas):
        company, lead = self._cas(cas)
        _reglages_de_la_societe(company)
        api = APIClient()
        api.force_authenticate(self._utilisateur(company))
        return api, company, lead

    def _apercu(self, api, lead, **corps):
        reponse = api.post(_tcl.URL_APERCU, dict({'lead': lead.pk, 'calepinage': None}, **corps), format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.json()


class ApercuIdentiqueTests(_Apercu, TestCase):
    """La sortie servie est celle d'avant les gains, champ par champ."""

    def _figer(self, nom, cas, **corps):
        api, company, lead = self._preparer(cas)
        if corps['imposes']:  # l'écran envoie le compte AVEC l'identifiant du panneau de la société
            corps['imposes'] = dict(corps['imposes'], panneau_produit_id=Produit.objects.get(
                company=company, nom='Panneau Jinko 550W').pk)
        photo = _masquer(_tcl._normaliser_figeage(self._apercu(api, lead, **corps)))
        fichier = DOSSIER / f'{nom}.json'
        if os.environ.get('UPDATE_GOLDEN') == '1':
            DOSSIER.mkdir(parents=True, exist_ok=True)
            fichier.write_text(json.dumps(photo, indent=1, sort_keys=True, ensure_ascii=False) + '\n',
                               encoding='utf-8')
        self.assertTrue(fichier.is_file(), f'golden {nom} absent : capturer avec UPDATE_GOLDEN=1')
        ecarts = _tcl._ecarts_figeage(json.loads(fichier.read_text(encoding='utf-8')), photo)
        self.assertEqual(ecarts, [], f'{nom} : la réponse de l\'aperçu a changé :\n' + '\n'.join(ecarts[:40]))
        self.assertEqual(photo['etat'], 'complet', photo.get('refus'))
        self.assertTrue(photo['valeurs'] and photo['blocs'])  # le golden n'est pas vide

    def test_residentiel_libre(self):
        self._figer('res_libre', 'res_facture_dirhams', entrees={}, imposes={})

    def test_residentiel_saisies_de_l_ecran(self):
        self._figer('res_saisies', 'res_conception_electrique', imposes={},
                    entrees={'facture_hiver': '2400', 'facture_ete': '3100', 'ete_differente': True})

    def test_residentiel_composition_imposee(self):
        self._figer('res_imposee', 'res_conception_electrique', entrees={}, imposes={'nb_panneaux': 9})

    def test_commercial_deux_options(self):
        self._figer('ci_deux_options', 'ci_commercial_deux_options', entrees={}, imposes={})

    def test_agricole(self):
        self._figer('agr_libre', 'agr_pompe_courbe', entrees={}, imposes={})


class ApercuRequetesTests(_Apercu, TestCase):
    """Un aperçu lit et compose chaque chose une fois."""

    def _requetes(self, cas, borne):
        api, _company, lead = self._preparer(cas)
        with CaptureQueriesContext(connection) as lues:
            self.assertEqual(self._apercu(api, lead, entrees={}, imposes={})['etat'], 'complet')
        sql = [q['sql'] for q in lues.captured_queries]
        gammes = sum('FROM "ventes_parametresgammes"' in q for q in sql)
        tables = Counter(re.findall(r'FROM "(\w+)"', ' '.join(sql))).most_common(12)
        self.assertLessEqual(len(sql), borne, tables)
        self.assertLessEqual(gammes, 1, tables)

    def test_requetes_residentiel(self):
        self._requetes('res_facture_dirhams', 40)

    def test_requetes_commercial(self):
        self._requetes('ci_commercial_deux_options', 80)

    def test_aucune_taille_composee_deux_fois(self):
        api, _company, lead = self._preparer('res_facture_dirhams')
        vues, vrai = Counter(), etape_composer.composer

        def compte(intention):
            vues[repr([(cle, valeur) for cle, valeur in sorted(vars(intention).items())
                       if cle not in ('company', 'reglages', 'avertissements')])] += 1
            return vrai(intention)

        with mock.patch.object(etape_composer, 'composer', compte):
            self._apercu(api, lead, entrees={}, imposes={})
        self.assertGreater(len(vues), 20)
        self.assertEqual(sum(vues.values()) - len(vues), 0,
                         f'{sum(vues.values())} compositions, {len(vues)} distinctes')


class CarnetDuCalculTests(SimpleTestCase):
    """Le carnet ne vit que le temps d'UN calcul."""

    def test_hors_carnet_rien_n_est_garde(self):
        appels = []
        memo_calcul.une_fois('c', lambda: appels.append(1))
        memo_calcul.une_fois('c', lambda: appels.append(1))
        self.assertEqual(len(appels), 2)

    def test_un_carnet_par_calcul(self):
        valeurs = iter(range(9))
        lire = lambda: memo_calcul.une_fois('c', lambda: next(valeurs))  # noqa: E731
        with memo_calcul.carnet_du_calcul():
            premier = lire()
            with memo_calcul.carnet_du_calcul():  # l'aperçu englobe la conception
                self.assertEqual(lire(), premier)
            self.assertEqual(lire(), premier)
        with memo_calcul.carnet_du_calcul():
            self.assertNotEqual(lire(), premier)
        self.assertFalse(memo_calcul.carnet_ouvert())

    def test_un_bareme_ne_se_confond_pas_avec_un_autre_de_memes_paliers(self):
        """Un barème est une liste qui porte son seuil hors de son ``repr`` : la clé du carnet le lit quand même."""
        from apps.ventes.quote_engine.pricing import TrancheTable

        paliers = [(100, 1.0), (None, 2.0)]
        premier = TrancheTable(paliers, selective_threshold=150, boundary_tolerance=10)
        second = TrancheTable(paliers, selective_threshold=250, boundary_tolerance=0)
        self.assertEqual(repr(premier), repr(second))
        self.assertNotEqual(memo_calcul.empreinte(premier), memo_calcul.empreinte(second))
        with memo_calcul.carnet_du_calcul():
            lus = [memo_calcul.copie_une_fois(lambda tranches: tranches.selective_threshold, tranches=table)
                   for table in (premier, second, premier)]
        self.assertEqual(lus, [150, 250, 150])
